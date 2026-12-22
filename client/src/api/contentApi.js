import { axiosClient } from "./axiosClient.js";

export const contentApi = {
  async list(params) {
    const { data } = await axiosClient.get("/content", { params });
    return data;
  },
  async getById(id) {
    const { data } = await axiosClient.get(`/content/${id}`);
    return data;
  },
  async generate(payload) {
    // AI LangGraph pipelines can exceed the default 15s timeout on live LLMs / cold starts
    const { data } = await axiosClient.post("/content/generate", payload, { timeout: 60_000 });
    return data;
  },
  async create(payload) {
    const { data } = await axiosClient.post("/content", payload);
    return data;
  },
  async update(id, payload) {
    const { data } = await axiosClient.put(`/content/${id}`, payload);
    return data;
  },
  async remove(id) {
    await axiosClient.delete(`/content/${id}`);
  },
  async approve(id, feedback = null) {
    const { data } = await axiosClient.post(`/content/${id}/approve`, { feedback });
    return data;
  },
  async reject(id, feedback = null) {
    const { data } = await axiosClient.post(`/content/${id}/reject`, { feedback });
    return data;
  },
  async regenerate(id, feedback = null) {
    const { data } = await axiosClient.post(
      `/content/${id}/regenerate`,
      { feedback },
      { timeout: 60_000 }
    );
    return data;
  },
};
