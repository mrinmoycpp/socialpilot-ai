import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";
export const TOKEN_STORAGE_KEY = "socialpilot_access_token";

export const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 15_000,
});

// Attach Bearer JWT automatically on every outgoing request
axiosClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Normalize Express backend error envelope into a predictable Error message
axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const apiError = error.response?.data?.error;
    const message =
      apiError?.message ||
      error.message ||
      "Something went wrong. Please try again.";

    const normalizedError = new Error(message);
    normalizedError.status = error.response?.status ?? null;
    normalizedError.code = apiError?.code ?? "network_error";
    normalizedError.details = apiError?.details ?? null;

    if (normalizedError.status === 401 && localStorage.getItem(TOKEN_STORAGE_KEY)) {
      window.dispatchEvent(new CustomEvent("socialpilot:unauthorized"));
    }

    return Promise.reject(normalizedError);
  }
);
