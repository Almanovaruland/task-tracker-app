import { io } from 'socket.io-client';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3000';
let socketInstance = null;

export const initiateSocketConnection = () => {
    if (!socketInstance) {
        const token = localStorage.getItem('token');
        socketInstance = io(SOCKET_URL, {
            auth: { token },
            transports: ['websocket']
        });
    }
    return socketInstance;
};

export const disconnectSocket = () => {
    if (socketInstance) {
        socketInstance.disconnect();
        socketInstance = null;
    }
};