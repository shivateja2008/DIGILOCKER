const BASE_URL = import.meta.env.VITE_API_URL || '';

async function request(endpoint, options = {}) {
  const token = localStorage.getItem('sdl_token');
  const vaultToken = sessionStorage.getItem('sdl_vault_token');

  const headers = {
    ...options.headers,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (vaultToken) {
    headers['x-vault-token'] = vaultToken;
  }

  // Don't set Content-Type if sending FormData (let browser set multipart boundary)
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const config = {
    ...options,
    headers,
  };

  if (config.body && !(config.body instanceof FormData) && typeof config.body === 'object') {
    config.body = JSON.stringify(config.body);
  }

  const response = await fetch(`${BASE_URL}${endpoint}`, config);

  // Handle file stream responses
  const contentType = response.headers.get('content-type') || '';
  const contentDisposition = response.headers.get('content-disposition') || '';
  if (contentDisposition ||
      contentType.includes('application/pdf') ||
      contentType.includes('image/') ||
      contentType.includes('video/') ||
      contentType.includes('audio/') ||
      contentType.includes('application/zip') ||
      contentType.includes('application/msword') ||
      contentType.includes('application/vnd.openxmlformats') ||
      contentType.includes('text/plain') ||
      contentType.includes('application/octet-stream')) {
    if (!response.ok) {
      throw new Error(`Failed to load file (${response.status})`);
    }
    return response.blob();
  }

  let data;
  try {
    data = await response.json();
  } catch (err) {
    data = { success: response.ok, message: response.statusText };
  }

  if (!response.ok) {
    if (
      response.status === 401 &&
      ['UNAUTHORIZED', 'TOKEN_EXPIRED', 'INVALID_TOKEN', 'USER_NOT_FOUND'].includes(data.code) &&
      typeof window !== 'undefined'
    ) {
      window.dispatchEvent(new CustomEvent('sdl:unauthorized', { detail: data }));
    }

    let msg = data.message || `Request failed with status ${response.status}`;
    if (response.status === 500 && (!data.message || data.message === 'Internal Server Error')) {
      msg = 'Backend server is not running or unreachable on port 5000. Please start the backend server with "npm start".';
    }
    if (response.status === 405) {
      msg = 'Static hosting (GitHub Pages) does not support direct backend API POST/PUT requests.';
    }
    const error = new Error(msg);
    error.status = response.status;
    error.code = data.code;
    error.data = data;
    throw error;
  }

  return data;
}

export const api = {
  get: (endpoint, options) => request(endpoint, { method: 'GET', ...options }),
  post: (endpoint, body, options) => request(endpoint, { method: 'POST', body, ...options }),
  put: (endpoint, body, options) => request(endpoint, { method: 'PUT', body, ...options }),
  delete: (endpoint, options) => request(endpoint, { method: 'DELETE', ...options }),

  // Helper for single/multi file uploads with FormData
  upload: (endpoint, formData, options) => {
    return request(endpoint, {
      method: 'POST',
      body: formData,
      ...options
    });
  }
};
