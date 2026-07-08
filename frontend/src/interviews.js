/**
 * Interview session API helpers (thin wrappers over the axios client).
 */
import api from './api'

export const INTERVIEW_TYPES = [
  { value: 'behavioral', label: 'Behavioral', blurb: 'Teamwork, conflict, leadership, failure — STAR-style.' },
  { value: 'technical', label: 'Technical', blurb: 'Data structures, algorithms, language internals, debugging.' },
  { value: 'system-design', label: 'System design', blurb: 'Design at scale: data models, bottlenecks, trade-offs.' },
  { value: 'role-specific', label: 'Role-specific', blurb: 'Questions tailored tightly to your target role.' },
  { value: 'coding', label: 'Coding', blurb: 'Solve problems in a live editor and run your code.' },
]

export const DIFFICULTIES = [
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
]

export const createInterview = (payload) =>
  api.post('/api/interviews', payload).then((r) => r.data)

export const listInterviews = () =>
  api.get('/api/interviews').then((r) => r.data)

export const getInterview = (id) =>
  api.get(`/api/interviews/${id}`).then((r) => r.data)

export const postAnswer = (id, content) =>
  api.post(`/api/interviews/${id}/messages`, { content }).then((r) => r.data)

export const endInterview = (id) =>
  api.post(`/api/interviews/${id}/end`).then((r) => r.data)

export const deleteInterview = (id) =>
  api.delete(`/api/interviews/${id}`).then((r) => r.data)

export const getLanguages = () =>
  api.get('/api/code/languages').then((r) => r.data)

export const runCode = (language, code, stdin = '') =>
  api.post('/api/code/run', { language, code, stdin }).then((r) => r.data)
