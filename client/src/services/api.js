/**
 * ACROCARE — Axios API Client
 * Base configuration, interceptors, and all endpoint helpers.
 */
import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 15000,
});

// ─── Token Management ───────────────────────────────────────────────────────
const getToken = () => localStorage.getItem('acrocare_token');
const setToken = (t) => localStorage.setItem('acrocare_token', t);
const clearToken = () => localStorage.removeItem('acrocare_token');

// ─── Request interceptor: attach JWT ────────────────────────────────────────
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ─── Response interceptor: auto-refresh on 401 ──────────────────────────────
let isRefreshing = false;
let refreshSubscribers = [];

function onRefreshed(token) {
  refreshSubscribers.forEach((cb) => cb(token));
  refreshSubscribers = [];
}

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    if (err.response?.status === 401 && !original._retry) {
      if (isRefreshing) {
        return new Promise((resolve) => {
          refreshSubscribers.push((token) => {
            original.headers.Authorization = `Bearer ${token}`;
            resolve(api(original));
          });
        });
      }
      original._retry = true;
      isRefreshing = true;
      try {
        const { data } = await axios.post('/api/auth/refresh', {}, { withCredentials: true });
        setToken(data.accessToken);
        onRefreshed(data.accessToken);
        original.headers.Authorization = `Bearer ${data.accessToken}`;
        return api(original);
      } catch {
        clearToken();
        window.location.href = '/login';
      } finally {
        isRefreshing = false;
      }
    }
    return Promise.reject(err);
  },
);

// ─── Auth ────────────────────────────────────────────────────────────────────
export const authApi = {
  register: (data) => api.post('/auth/register', data),
  login: async (data) => {
    const res = await api.post('/auth/login', data);
    if (res.data.accessToken) setToken(res.data.accessToken);
    return res;
  },
  logout: () => { clearToken(); return api.post('/auth/logout'); },
  me: () => api.get('/auth/me'),
  refresh: () => api.post('/auth/refresh'),
};

// ─── Counsellors ─────────────────────────────────────────────────────────────
export const counsellorsApi = {
  list: () => api.get('/counsellors'),
  get: (id) => api.get(`/counsellors/${id}`),
  getAvailability: (id) => api.get(`/counsellors/${id}/availability`),
  getMySlots: () => api.get('/counsellors/my/slots'),
  createSlot: (data) => api.post('/counsellors/availability', data),
  updateSlot: (id, data) => api.put(`/counsellors/availability/${id}`, data),
  deleteSlot: (id) => api.delete(`/counsellors/availability/${id}`),
};

// ─── Appointments ─────────────────────────────────────────────────────────────
export const appointmentsApi = {
  book: (data) => api.post('/appointments', data),
  list: () => api.get('/appointments'),
  get: (id) => api.get(`/appointments/${id}`),
  cancel: (id, reason) => api.put(`/appointments/${id}/cancel`, { reason }),
};

// ─── Sessions ─────────────────────────────────────────────────────────────────
export const sessionsApi = {
  start: (id) => api.post(`/sessions/${id}/start`),
  end: (id) => api.post(`/sessions/${id}/end`),
  active: () => api.get('/sessions/active'),
};

// ─── Waitlist ─────────────────────────────────────────────────────────────────
export const waitlistApi = {
  join: (data) => api.post('/waitlist', data),
  mine: () => api.get('/waitlist/my'),
  leave: (id) => api.delete(`/waitlist/${id}`),
  listForCounsellor: () => api.get('/waitlist'),
  acceptOffer: (id) => api.post(`/waitlist/offers/${id}/accept`),
  declineOffer: (id) => api.post(`/waitlist/offers/${id}/decline`),
  myOffers: () => api.get('/waitlist/offers/my'),
};

// ─── Wellness ─────────────────────────────────────────────────────────────────
export const wellnessApi = {
  create: (data) => api.post('/wellness-records', data),
  get: (apptId) => api.get(`/wellness-records/${apptId}`),
  update: (apptId, data) => api.put(`/wellness-records/${apptId}`, data),
  listMine: () => api.get('/wellness-records/my'),
};

// ─── Notifications ────────────────────────────────────────────────────────────
export const notificationsApi = {
  list: () => api.get('/notifications'),
  markRead: (id) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put('/notifications/read-all'),
};

// ─── Admin ────────────────────────────────────────────────────────────────────
export const adminApi = {
  stats: () => api.get('/admin/dashboard'),
  users: () => api.get('/admin/users'),
  updateUser: (id, data) => api.put(`/admin/users/${id}`, data),
  toggleUser: (id) => api.put(`/admin/users/${id}/toggle`),
  appointments: (params) => api.get('/admin/appointments', { params }),
  counsellors: () => api.get('/admin/counsellors'),
  createCounsellor: (data) => api.post('/admin/counsellors', data),
  updateCounsellor: (id, data) => api.put(`/admin/counsellors/${id}`, data),
  analytics: () => api.get('/admin/analytics'),
  recalculateBuffers: () => api.post('/admin/analytics/recalculate-buffers'),
  activity: () => api.get('/admin/activity'),
};

// ─── Students ─────────────────────────────────────────────────────────────────
export const studentsApi = {
  profile: () => api.get('/students/profile'),
  updateProfile: (data) => api.put('/students/profile', data),
};

export { getToken, setToken, clearToken };
export default api;
