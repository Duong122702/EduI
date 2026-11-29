import axiosClient from '../config/axiosClient';

export const logoutApi = async () => {
  return await axiosClient.post('/auth/logout', {}, { withCredentials: true });
};
