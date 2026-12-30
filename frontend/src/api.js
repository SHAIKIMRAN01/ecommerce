const BASE_URL = "";

export async function apiFetch(path, options = {}) {
  try {
    const res = await fetch(BASE_URL + path, {
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
      ...options,
    });

    if (!res.ok) {
      let message = "API error: " + res.status;
      try {
        const body = await res.json();
        if (body && body.message) message = body.message;
      } catch (_) {}
      const err = new Error(message);
      err.status = res.status;
      throw err;
    }

    return await res.json();
  } catch (err) {
    console.error("apiFetch error:", err);
    throw err;
  }
}
