'use client';

export async function uploadPrivateImageFile(
  file: File,
  scope: 'profile' | 'products' | 'wardrobe' | 'tryon' | 'inspiration',
): Promise<{ storage_path: string; signed_url: string | null }> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('scope', scope);

  const res = await fetch('/api/storage/upload', {
    method: 'POST',
    body: formData,
  });

  const json = (await res.json()) as {
    storage_path?: string;
    signed_url?: string | null;
    error?: string;
  };

  if (!res.ok || !json.storage_path) {
    throw new Error(json.error ?? 'Failed to upload image to private storage.');
  }

  return {
    storage_path: json.storage_path,
    signed_url: json.signed_url ?? null,
  };
}
