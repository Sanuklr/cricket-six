async function api(path, options = {}) {
    const response = await fetch(SUPABASE_URL + "/rest/v1/" + path, {
        ...options,
        headers: {
            ...headers,
            ...(options.headers || {})
        }
    });

    const text = await response.text();

    if (!response.ok) {
        throw new Error(text || `HTTP ${response.status}`);
    }

    if (!text) {
        return null;
    }

    try {
        return JSON.parse(text);
    } catch (error) {
        return text;
    }
}
