import { refreshDjangoSession } from "@/lib/django-auth";
import type { DataRepository, Dataset } from "@/lib/types";
import { validateDataset } from "@/lib/validation";

export class DjangoRepository implements DataRepository {
  readonly source = "django" as const;

  constructor(private readonly apiUrl: string) {}

  async load(): Promise<Dataset> {
    const response = await fetch(`${this.apiUrl}/api/v1/dataset`, {
      credentials: "include",
    });
    if (!response.ok) throw new Error(`Django dataset load failed: ${response.status}`);
    return validateDataset(await response.json());
  }

  async save(dataset: Dataset): Promise<void> {
    const body = JSON.stringify(validateDataset(dataset));
    let response = await this.put(body);
    // An expired access cookie rejects the write with 401/403. Refresh the token
    // from the HTTP-only refresh cookie and retry once before giving up, so a
    // long editing session keeps persisting to the database instead of silently
    // falling back to browser-local storage.
    if (response.status === 401 || response.status === 403) {
      if (await refreshDjangoSession()) {
        response = await this.put(body);
      }
    }
    if (!response.ok) throw new Error(`Django dataset save failed: ${response.status}`);
  }

  private put(body: string): Promise<Response> {
    return fetch(`${this.apiUrl}/api/v1/dataset`, {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body,
    });
  }
}
