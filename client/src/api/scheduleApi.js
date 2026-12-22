import { axiosClient } from "./axiosClient.js";

export const scheduleApi = {
  async list(params) {
    const { data } = await axiosClient.get("/schedule", { params });
    return data;
  },
  async create(payload) {
    const { data } = await axiosClient.post("/schedule", payload);
    return data;
  },
  async reschedule(id, payload) {
    const { data } = await axiosClient.put(`/schedule/${id}`, payload);
    return data;
  },
  async cancel(id) {
    await axiosClient.delete(`/schedule/${id}`);
  },
};
