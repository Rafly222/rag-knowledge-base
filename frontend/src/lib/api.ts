import type { Document, HealthResponse } from "@/types";

const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(
  /\/+$/,
  ""
);

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const endpoint = path.startsWith("/") ? path : `/${path}`;
  const response = await fetch(`${API_BASE_URL}${endpoint}`, init);

  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }

  return response.json() as Promise<T>;
}

async function getErrorMessage(response: Response): Promise<string> {
  const responseText = await response.text();

  if (responseText) {
    try {
      const body: unknown = JSON.parse(responseText);
      if (
        typeof body === "object" &&
        body !== null &&
        "detail" in body &&
        typeof body.detail === "string"
      ) {
        return body.detail;
      }
    } catch {
      return responseText;
    }
  }

  return `API request failed with status ${response.status}`;
}

export function checkHealth(): Promise<HealthResponse> {
  return apiFetch<HealthResponse>("/health", { cache: "no-store" });
}

export function getDocuments(): Promise<Document[]> {
  return apiFetch<Document[]>("/api/documents", { cache: "no-store" });
}

export function uploadDocument(
  file: File,
  onProgress?: (progress: number) => void
): Promise<Document> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const formData = new FormData();
    formData.append("file", file);

    request.open("POST", `${API_BASE_URL}/api/documents/upload`);
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });
    request.addEventListener("load", () => {
      if (request.status < 200 || request.status >= 300) {
        try {
          const body: unknown = JSON.parse(request.responseText);
          if (
            typeof body === "object" &&
            body !== null &&
            "detail" in body &&
            typeof body.detail === "string"
          ) {
            reject(new Error(body.detail));
            return;
          }
        } catch {
          reject(
            new Error(
              request.responseText || `API request failed with status ${request.status}`
            )
          );
          return;
        }

        reject(new Error(`API request failed with status ${request.status}`));
        return;
      }

      try {
        resolve(JSON.parse(request.responseText) as Document);
      } catch {
        reject(new Error("The API returned an invalid document response"));
      }
    });
    request.addEventListener("error", () => {
      reject(new Error("Unable to reach the document service"));
    });
    request.send(formData);
  });
}

export async function deleteDocument(documentId: string): Promise<void> {
  const endpoint = `/api/documents/${encodeURIComponent(documentId)}`;
  const response = await fetch(`${API_BASE_URL}${endpoint}`, { method: "DELETE" });

  if (!response.ok) {
    throw new Error(await getErrorMessage(response));
  }
}
