import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

process.env.NEXT_PUBLIC_API_URL = "http://localhost:8000///";

const api = await import("../src/lib/api.ts");
const originalFetch = globalThis.fetch;
const originalXMLHttpRequest = globalThis.XMLHttpRequest;

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.XMLHttpRequest = originalXMLHttpRequest;
});

const documentResponse = {
  id: "document-1",
  filename: "notes.md",
  content_type: "text/markdown",
  file_size: 5,
  chunk_count: 1,
  status: "indexed",
  error_message: null,
  created_at: "2026-12-24T00:00:00Z"
};

test("lists documents from the configured API base URL", async () => {
  let requestedUrl = "";
  globalThis.fetch = async (url) => {
    requestedUrl = String(url);
    return new Response(JSON.stringify([documentResponse]), { status: 200 });
  };

  assert.deepEqual(await api.getDocuments(), [documentResponse]);
  assert.equal(requestedUrl, "http://localhost:8000/api/documents");
});

test("sends chat requests with the backend contract and returns citations", async () => {
  let request;
  const chatResponse = {
    answer: "A grounded answer.",
    citations: [
      {
        document_id: "document-1",
        document_name: "notes.md",
        chunk_index: 2,
        excerpt: "Relevant source text."
      }
    ]
  };
  globalThis.fetch = async (url, init) => {
    request = { url: String(url), ...init };
    return new Response(JSON.stringify(chatResponse), { status: 200 });
  };

  assert.deepEqual(
    await api.sendChatMessage({ query: "What happened?", document_id: "document-1" }),
    chatResponse
  );
  assert.equal(request.url, "http://localhost:8000/api/chat");
  assert.equal(request.method, "POST");
  assert.equal(request.headers["Content-Type"], "application/json");
  assert.deepEqual(JSON.parse(request.body), {
    query: "What happened?",
    document_id: "document-1"
  });
});

test("explains chat service network and HTTP failures", async () => {
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed");
  };
  await assert.rejects(
    api.sendChatMessage({ query: "What happened?" }),
    /backend is running and CORS allows this frontend/
  );

  globalThis.fetch = async () =>
    new Response(JSON.stringify({ detail: "Unable to generate a grounded answer" }), {
      status: 502
    });
  await assert.rejects(
    api.sendChatMessage({ query: "What happened?" }),
    /status 502: Unable to generate a grounded answer/
  );
});

test("deletes a document without parsing the empty response body", async () => {
  let request;
  globalThis.fetch = async (url, init) => {
    request = { url: String(url), method: init?.method };
    return new Response(null, { status: 204 });
  };

  await api.deleteDocument("document/id");
  assert.deepEqual(request, {
    url: "http://localhost:8000/api/documents/document%2Fid",
    method: "DELETE"
  });
});

test("uploads multipart data and reports request progress", async () => {
  const requests = [];

  globalThis.XMLHttpRequest = class {
    listeners = new Map();
    uploadListeners = new Map();
    upload = {
      addEventListener: (name, listener) => this.uploadListeners.set(name, listener)
    };
    status = 201;
    responseText = JSON.stringify(documentResponse);

    open(method, url) {
      this.method = method;
      this.url = url;
    }

    addEventListener(name, listener) {
      this.listeners.set(name, listener);
    }

    send(body) {
      this.body = body;
      requests.push(this);
      this.uploadListeners.get("progress")?.({
        lengthComputable: true,
        loaded: 5,
        total: 10
      });
      this.listeners.get("load")?.();
    }
  };

  const progress = [];
  const file = new File(["hello"], "notes.md", { type: "text/markdown" });
  assert.deepEqual(
    await api.uploadDocument(file, (value) => progress.push(value)),
    documentResponse
  );
  assert.deepEqual(progress, [50]);
  assert.equal(requests[0].method, "POST");
  assert.equal(requests[0].url, "http://localhost:8000/api/documents/upload");
  assert.equal(requests[0].body.get("file").name, "notes.md");
});

test("surfaces upload validation errors returned by the API", async () => {
  globalThis.XMLHttpRequest = class {
    listeners = new Map();
    upload = { addEventListener() {} };
    status = 415;
    responseText = JSON.stringify({ detail: "Only PDF, Markdown, and TXT files are supported" });

    open() {}

    addEventListener(name, listener) {
      this.listeners.set(name, listener);
    }

    send() {
      this.listeners.get("load")?.();
    }
  };

  const file = new File(["hello"], "notes.docx");
  await assert.rejects(
    api.uploadDocument(file),
    /Only PDF, Markdown, and TXT files are supported/
  );
});
