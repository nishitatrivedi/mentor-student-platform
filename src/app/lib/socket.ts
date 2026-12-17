import { io } from "socket.io-client";

const SOCKET_URL = "http://https://mentor-space-backend.onrender.com";

export const socket = io(SOCKET_URL, {
  autoConnect: false,
  transports: ["websocket"],
});