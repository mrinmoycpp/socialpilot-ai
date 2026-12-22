import { axiosClient } from "./axiosClient.js";

export const socialApi = {
  async list(workspaceId) {
    const { data } = await axiosClient.get("/social-accounts", { params: { workspaceId } });
    return data;
  },
  async connect(payload) {
    const { data } = await axiosClient.post("/social-accounts/connect", payload);
    return data;
  },
  async disconnect(id) {
    await axiosClient.delete(`/social-accounts/${id}`);
  },
};
