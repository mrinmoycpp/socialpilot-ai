import { axiosClient } from "./axiosClient.js";

export const authApi = {
  async register(payload) {
    const { data } = await axiosClient.post("/auth/register", payload);
    return data;
  },
  async login(payload) {
    const { data } = await axiosClient.post("/auth/login", payload);
    return data;
  },
  async logout() {
    const { data } = await axiosClient.post("/auth/logout");
    return data;
  },
  async getMe() {
    const { data } = await axiosClient.get("/auth/me");
    return data;
  },
};
