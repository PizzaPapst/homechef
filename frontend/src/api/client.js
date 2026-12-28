const API_BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : await res.text().catch(() => null);

  if (!res.ok) {
    const message =
      (data && (Array.isArray(data.message) ? data.message.join(', ') : data.message)) ||
      `Anfrage fehlgeschlagen (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export function fetchRecipes(query = '', options = {}) {
  const params = new URLSearchParams();
  const trimmed = typeof query === 'string' ? query.trim() : '';
  if (trimmed) {
    params.set('q', trimmed);
  }
  const ingredients = Array.isArray(options?.ingredients)
    ? options.ingredients
    : [];
  for (const item of ingredients) {
    if (typeof item === 'string' && item.trim()) {
      params.append('ingredient', item.trim());
    }
  }
  const qs = params.toString();
  return request(`/recipes${qs ? `?${qs}` : ''}`, {
    signal: options?.signal,
  });
}

export function fetchRecipe(id) {
  return request(`/recipes/${id}`);
}

export function createRecipe(payload, options = {}) {
  return request('/recipes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: options?.signal,
  });
}

export function updateRecipe(id, payload) {
  return request(`/recipes/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteRecipe(id) {
  return request(`/recipes/${id}`, {
    method: 'DELETE',
  });
}

export function createNote(recipeId, text) {
  return request(`/recipes/${recipeId}/notes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
}

export function updateNote(recipeId, noteId, text) {
  return request(`/recipes/${recipeId}/notes/${noteId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
}

export function deleteNote(recipeId, noteId) {
  return request(`/recipes/${recipeId}/notes/${noteId}`, {
    method: 'DELETE',
  });
}

export function importFromUrl(url, optionsOrTargetSystem = {}, maybeSignal) {
  const opts =
    typeof optionsOrTargetSystem === 'string'
      ? { targetUnitSystem: optionsOrTargetSystem }
      : optionsOrTargetSystem || {};
  const signal = maybeSignal ?? opts.signal;
  const body = { url };
  if (opts.targetUnitSystem) {
    body.targetUnitSystem = opts.targetUnitSystem;
  }
  return request('/import/url', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
}

export function importFromScreenshot(fileOrOptions, options = {}) {
  const isBlobLike =
    typeof Blob !== 'undefined' && fileOrOptions instanceof Blob;

  let files = [];
  let file = null;
  let demoKey = null;
  let signal = options?.signal;

  if (isBlobLike) {
    file = fileOrOptions;
  } else if (Array.isArray(fileOrOptions)) {
    files = fileOrOptions.filter(Boolean);
  } else if (
    typeof FileList !== 'undefined' &&
    fileOrOptions instanceof FileList
  ) {
    files = Array.from(fileOrOptions);
  } else if (fileOrOptions && typeof fileOrOptions === 'object') {
    if (fileOrOptions.files) {
      files = Array.from(fileOrOptions.files).filter(Boolean);
    }
    file = fileOrOptions.file ?? null;
    demoKey = fileOrOptions.demoKey ?? null;
    signal = signal ?? fileOrOptions.signal;
  }

  if (demoKey) {
    return request('/import/screenshot', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ demoKey }),
      signal,
    });
  }

  const formData = new FormData();
  if (files.length > 0) {
    for (const item of files) {
      formData.append('files', item);
    }
  } else if (file) {
    formData.append('file', file);
  }
  return request('/import/screenshot', {
    method: 'POST',
    body: formData,
    signal,
  });
}

export function fetchSubstitutes({ ingredient, recipeTitle, dishContext }) {
  return request('/substitutes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ingredient, recipeTitle, dishContext }),
  });
}

export function fetchShopping() {
  return request('/shopping');
}

export function addRecipeToShopping(payload) {
  return request('/shopping/from-recipe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function removeRecipeFromShopping({ recipeId, recipeTitle }) {
  const body = { recipeTitle };
  if (recipeId !== undefined && recipeId !== null) {
    body.recipeId = recipeId;
  }
  return request('/shopping/remove-recipe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function addShoppingItem(payload) {
  const body = {
    name: payload?.name,
  };
  if (payload?.amount !== undefined) body.amount = payload.amount;
  if (payload?.unit !== undefined) body.unit = payload.unit;
  if (payload?.note !== undefined) body.note = payload.note;

  return request('/shopping', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function updateShoppingItem(id, payload) {
  const body = {};
  if (payload?.checked !== undefined) body.checked = payload.checked;
  if (payload?.amount !== undefined) body.amount = payload.amount;
  if (payload?.unit !== undefined) body.unit = payload.unit;
  if (payload?.name !== undefined) body.name = payload.name;
  if (payload?.note !== undefined) body.note = payload.note;

  return request(`/shopping/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function clearRecentlyCheckedShopping() {
  return request('/shopping/checked', {
    method: 'DELETE',
  });
}

export function deleteCheckedShopping() {
  return clearRecentlyCheckedShopping();
}

export function deleteShoppingItem(id) {
  return request(`/shopping/${id}`, {
    method: 'DELETE',
  });
}

export function fetchSettings() {
  return request('/settings');
}

export function updateSettings(payload) {
  const input = typeof payload === 'string' ? { unitSystem: payload } : payload || {};
  const body = {};
  if (input.unitSystem !== undefined) body.unitSystem = input.unitSystem;
  if (input.pantryStaples !== undefined) body.pantryStaples = input.pantryStaples;
  if (input.resetPantryStaples !== undefined) body.resetPantryStaples = input.resetPantryStaples;

  return request('/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function adminReset(adminKey) {
  return request('/admin/reset', {
    method: 'POST',
    headers: {
      'x-admin-key': adminKey,
    },
  });
}
