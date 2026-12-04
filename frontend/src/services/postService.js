import api from './api';

export function fetchPosts(scope, artistId, before, signal) {
  const path = { following: '/following', artist: `/artist/${artistId}` }[scope] || '';
  return api.get(`/posts${path}`, { params: { before }, signal }).then(response => response.data);
}

export function savePost(id, text, keptImages, files, poll) {
  const data = new FormData();
  data.set('text', text);
  if (id) data.set('keepImages', keptImages.join(','));
  if (poll) data.set('poll', JSON.stringify(poll));
  for (const file of files) data.append('images', file);
  const request = id ? api.put(`/posts/${id}`, data) : api.post('/posts', data);
  return request.then(response => response.data);
}

export const deletePost = id => api.delete(`/posts/${id}`);

export function voteInPoll(id, option) {
  return api.put(`/posts/${id}/poll/vote`, { option }).then(response => response.data);
}

export function changeReaction(id, emoji) {
  const url = `/posts/${id}/reaction`;
  return (emoji ? api.put(url, { emoji }) : api.delete(url)).then(response => response.data);
}
