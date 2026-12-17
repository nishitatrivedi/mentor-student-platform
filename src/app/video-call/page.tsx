
"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { socket } from "../lib/socket";

const DEFAULT_SESSION_ID = "d9dca148-2b7e-42c5-8fe1-f6fa25b31164";

function VideoCallContent() {
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("sessionId") || DEFAULT_SESSION_ID;

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const pendingCandidates = useRef<RTCIceCandidateInit[]>([]);
  const joinedRef = useRef(false);
  const startingRef = useRef(false);
  const handlersRef = useRef<Record<string, (...args: any[]) => void>>({});

  const [started, setStarted] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState("Ready to start your call.");

  const removeSocketHandlers = () => {
    Object.entries(handlersRef.current).forEach(([event, handler]) => {
      socket.off(event, handler);
    });

    handlersRef.current = {};
  };

  const createPeerConnection = () => {
    if (peerRef.current) return peerRef.current;

    const peer = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
      ],
    });

    peerRef.current = peer;

    localStreamRef.current?.getTracks().forEach((track) => {
      peer.addTrack(track, localStreamRef.current!);
    });

    peer.ontrack = (event) => {
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = event.streams[0];
      }

      setStatus("Connected with your session partner.");
    };

    peer.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit("ice-candidate", {
          sessionId,
          candidate: event.candidate,
        });
      }
    };

    peer.onconnectionstatechange = () => {
      if (peer.connectionState === "connected") {
        setStatus("Video call connected.");
      } else if (peer.connectionState === "disconnected") {
        setStatus("Partner disconnected.");
      } else if (peer.connectionState === "failed") {
        setStatus("Connection failed. Please try again.");
      } else if (peer.connectionState === "connecting") {
        setStatus("Connecting video...");
      }
    };

    return peer;
  };

  const startCall = async () => {
    if (startingRef.current || joinedRef.current) return;

    startingRef.current = true;

    let stream: MediaStream | null = null;

    try {
      const token = localStorage.getItem("token");

      if (!token) {
        setStatus("Please login first.");
        startingRef.current = false;
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus("Camera and microphone are not supported here.");
        startingRef.current = false;
        return;
      }

      setStatus("Requesting camera and microphone...");

      stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      localStreamRef.current = stream;

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      socket.auth = { token };

      const handlePeerJoined = async () => {
        try {
          if (peerRef.current) return;

          const peer = createPeerConnection();
          const offer = await peer.createOffer();

          await peer.setLocalDescription(offer);

          socket.emit("video-offer", {
            sessionId,
            offer,
          });

          setStatus("Calling your session partner...");
        } catch (error) {
          console.error("Offer error:", error);
          setStatus("Could not start the video connection.");
        }
      };

      const handleVideoOffer = async (data: any) => {
        try {
          if (!data?.offer) return;

          const peer = createPeerConnection();

          await peer.setRemoteDescription(
            new RTCSessionDescription(data.offer)
          );

          for (const candidate of pendingCandidates.current) {
            await peer.addIceCandidate(
              new RTCIceCandidate(candidate)
            );
          }

          pendingCandidates.current = [];

          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);

          socket.emit("video-answer", {
            sessionId,
            answer,
          });

          setStatus("Connecting to your session partner...");
        } catch (error) {
          console.error("Offer handling error:", error);
          setStatus("Could not answer the video call.");
        }
      };

      const handleVideoAnswer = async (data: any) => {
        try {
          if (!data?.answer || !peerRef.current) return;

          await peerRef.current.setRemoteDescription(
            new RTCSessionDescription(data.answer)
          );

          for (const candidate of pendingCandidates.current) {
            await peerRef.current.addIceCandidate(
              new RTCIceCandidate(candidate)
            );
          }

          pendingCandidates.current = [];
          setStatus("Connecting video...");
        } catch (error) {
          console.error("Answer handling error:", error);
        }
      };

      const handleIceCandidate = async (data: any) => {
        if (!data?.candidate) return;

        try {
          if (peerRef.current?.remoteDescription) {
            await peerRef.current.addIceCandidate(
              new RTCIceCandidate(data.candidate)
            );
          } else {
            pendingCandidates.current.push(data.candidate);
          }
        } catch (error) {
          console.error("ICE candidate error:", error);
        }
      };

      const handlePeerLeft = () => {
        peerRef.current?.close();
        peerRef.current = null;
        pendingCandidates.current = [];

        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = null;
        }

        setStatus("Your session partner left the call.");
      };

      handlersRef.current = {
        "video-peer-joined": handlePeerJoined,
        "video-offer": handleVideoOffer,
        "video-answer": handleVideoAnswer,
        "ice-candidate": handleIceCandidate,
        "video-peer-left": handlePeerLeft,
      };

      Object.entries(handlersRef.current).forEach(([event, handler]) => {
        socket.on(event, handler);
      });

      const joinVideoSession = () => {
        if (joinedRef.current) return;

        socket.emit("join-video-session", sessionId, (result: any) => {
          if (result?.success) {
            joinedRef.current = true;
            startingRef.current = false;
            setStarted(true);
            setStatus("Joined video session. Waiting for partner...");
          } else {
            setStatus(result?.message || "Unable to join video session.");

            removeSocketHandlers();

            stream?.getTracks().forEach((track) => track.stop());
            localStreamRef.current = null;

            if (localVideoRef.current) {
              localVideoRef.current.srcObject = null;
            }

            socket.disconnect();
            startingRef.current = false;
          }
        });
      };

      if (socket.connected) {
        joinVideoSession();
      } else {
        const handleConnect = () => {
          socket.off("connect_error", handleConnectError);
          joinVideoSession();
        };

        const handleConnectError = (error: any) => {
          console.error("Socket connection error:", error);

          setStatus("Backend connection failed.");

          removeSocketHandlers();

          stream?.getTracks().forEach((track) => track.stop());
          localStreamRef.current = null;

          if (localVideoRef.current) {
            localVideoRef.current.srcObject = null;
          }

          socket.disconnect();
          startingRef.current = false;
        };

        socket.once("connect", handleConnect);
        socket.once("connect_error", handleConnectError);

        socket.connect();
      }
    } catch (error) {
      console.error("Start call error:", error);

      stream?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }

      setStatus("Camera or microphone permission denied or unavailable.");
      startingRef.current = false;
    }
  };

  const toggleMicrophone = () => {
    const track = localStreamRef.current?.getAudioTracks()[0];

    if (track) {
      track.enabled = !track.enabled;
      setMuted(!track.enabled);
    }
  };

  const toggleCamera = () => {
    const track = localStreamRef.current?.getVideoTracks()[0];

    if (track) {
      track.enabled = !track.enabled;
      setCameraOff(!track.enabled);
    }
  };

  const shareScreen = async () => {
    try {
      const sender = peerRef.current?.getSenders().find(
        (item) => item.track?.kind === "video"
      );

      if (sharing) {
        const cameraTrack = localStreamRef.current?.getVideoTracks()[0];

        if (cameraTrack && sender) {
          await sender.replaceTrack(cameraTrack);
        }

        screenTrackRef.current?.stop();
        screenTrackRef.current = null;
        setSharing(false);
        return;
      }

      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
      });

      const screenTrack = screenStream.getVideoTracks()[0];
      screenTrackRef.current = screenTrack;

      if (sender) {
        await sender.replaceTrack(screenTrack);
      }

      screenTrack.onended = async () => {
        const cameraTrack = localStreamRef.current?.getVideoTracks()[0];

        if (cameraTrack && sender) {
          await sender.replaceTrack(cameraTrack);
        }

        screenTrackRef.current = null;
        setSharing(false);
      };

      setSharing(true);
    } catch (error) {
      console.error("Screen sharing error:", error);
      setStatus("Screen sharing was cancelled or unavailable.");
    }
  };

  const endCall = () => {
    removeSocketHandlers();

    peerRef.current?.close();
    peerRef.current = null;

    screenTrackRef.current?.stop();
    screenTrackRef.current = null;

    localStreamRef.current?.getTracks().forEach((track) => {
      track.stop();
    });

    localStreamRef.current = null;
    pendingCandidates.current = [];

    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }

    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }

    socket.disconnect();

    joinedRef.current = false;
    startingRef.current = false;

    setStarted(false);
    setMuted(false);
    setCameraOff(false);
    setSharing(false);
    setStatus("Call ended.");
  };

  useEffect(() => {
    return () => {
      removeSocketHandlers();

      peerRef.current?.close();
      peerRef.current = null;

      screenTrackRef.current?.stop();

      localStreamRef.current?.getTracks().forEach((track) => {
        track.stop();
      });

      localStreamRef.current = null;
      pendingCandidates.current = [];

      joinedRef.current = false;
      startingRef.current = false;

      socket.disconnect();
    };
  }, []);

  return (
    <main className="min-h-screen bg-slate-950 p-6 text-white">
      <div className="mx-auto max-w-6xl">
        <h1 className="mb-2 text-3xl font-bold text-blue-400">
          MentorSpace Video Call
        </h1>

        <p className="mb-6 text-sm text-slate-400">
          One-on-one mentor and student meeting
        </p>

        <div className="grid gap-5 md:grid-cols-2">
          <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="h-72 w-full object-cover"
            />
            <p className="p-3 text-center">You</p>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-700 bg-slate-900">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="h-72 w-full object-cover"
            />
            <p className="p-3 text-center">Mentor / Student</p>
          </div>
        </div>

        <p className="mt-5 text-center text-sm text-slate-300">
          Status: {status}
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {!started ? (
            <button
              onClick={startCall}
              disabled={startingRef.current}
              className="rounded-lg bg-green-600 px-6 py-3 font-semibold hover:bg-green-700 disabled:opacity-50"
            >
              Start Call
            </button>
          ) : (
            <>
              <button
                onClick={toggleMicrophone}
                className="rounded-lg bg-slate-700 px-5 py-3 hover:bg-slate-600"
              >
                {muted ? "Unmute Mic" : "Mute Mic"}
              </button>

              <button
                onClick={toggleCamera}
                className="rounded-lg bg-slate-700 px-5 py-3 hover:bg-slate-600"
              >
                {cameraOff ? "Turn Camera On" : "Turn Camera Off"}
              </button>

              <button
                onClick={shareScreen}
                className="rounded-lg bg-blue-600 px-5 py-3 hover:bg-blue-700"
              >
                {sharing ? "Stop Sharing" : "Share Screen"}
              </button>

              <button
                onClick={endCall}
                className="rounded-lg bg-red-600 px-5 py-3 hover:bg-red-700"
              >
                End Call
              </button>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

export default function VideoCallPage() {
  return (
    <Suspense
      fallback={
        <p className="p-6 text-white">Loading video call...</p>
      }
    >
      <VideoCallContent />
    </Suspense>
  );
}
