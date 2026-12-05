import type { DataRepository } from "@/lib/types";
import { DjangoRepository } from "@/lib/repositories/django-repository";
import { LocalRepository } from "@/lib/repositories/local-repository";
import { isLocalEscapeHatch } from "@/lib/runtime-mode";

/** Thrown when the backend is configured but cannot be reached or refuses. */
export class BackendConnectionError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = "BackendConnectionError";
  }
}

export interface RepositoryResult {
  repository: DataRepository;
}

/**
 * Resolves the live data repository. The Django backend is the source of truth:
 * if it is configured but unreachable we surface a {@link BackendConnectionError}
 * so the UI can show a neutral "not connected" state. There is no silent
 * fallback to fictional sample data. A browser-local repository is used only
 * when the developer opts in with `NEXT_PUBLIC_USE_LOCAL_DATA=true`.
 */
export async function createRepository(): Promise<RepositoryResult> {
  if (isLocalEscapeHatch) {
    return { repository: new LocalRepository() };
  }

  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  if (!apiUrl) {
    throw new BackendConnectionError(
      "The listing service is not configured (set NEXT_PUBLIC_API_URL).",
    );
  }

  const remote = new DjangoRepository(apiUrl);
  try {
    await withTimeout(remote.load(), 8_000, "The listing service did not respond.");
  } catch (error) {
    throw new BackendConnectionError(
      error instanceof Error ? error.message : "Could not reach the listing service.",
      error,
    );
  }
  return { repository: remote };
}

function withTimeout<T>(
  operation: Promise<T>,
  milliseconds: number,
  timeoutMessage: string,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(
      () => reject(new Error(timeoutMessage)),
      milliseconds,
    );
    operation.then(
      (value) => {
        window.clearTimeout(timeout);
        resolve(value);
      },
      (error: unknown) => {
        window.clearTimeout(timeout);
        reject(error);
      },
    );
  });
}
