import { axiosClient } from "./axiosClient.js";

export const analyticsApi = {
  async getOverview(workspaceId) {
    const { data } = await axiosClient.get("/analytics/overview", { params: { workspaceId } });
    return data;
  },
  async getPlatforms(workspaceId) {
    const { data } = await axiosClient.get("/analytics/platforms", { params: { workspaceId } });
    return data;
  },
};
