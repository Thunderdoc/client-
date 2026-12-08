import { connectGoogleDriveWithConsent, getCachedDriveAccessToken } from '../firebase';

export interface DriveBackupResult {
  fileId: string;
  fileName: string;
  uploadedAt: string;
}

export async function uploadJsonBackupToGoogleDrive(params: {
  fileName: string;
  jsonPayload: string;
}): Promise<DriveBackupResult> {
  let token = getCachedDriveAccessToken();
  if (!token) {
    const authResult = await connectGoogleDriveWithConsent();
    token = authResult.accessToken;
  }

  const metadata = {
    name: params.fileName,
    mimeType: 'application/json',
  };

  const boundary = `vaidyaforce_${Date.now()}`;
  const multipartBody =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    'Content-Type: application/json\r\n\r\n' +
    `${params.jsonPayload}\r\n` +
    `--${boundary}--`;

  const response = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => 'Upload error');
    throw new Error(`Google Drive backup failed (${response.status}): ${detail.slice(0, 120)}`);
  }

  const created = (await response.json()) as { id?: string; name?: string };
  return {
    fileId: created.id ?? `drive-${Date.now()}`,
    fileName: created.name ?? params.fileName,
    uploadedAt: new Date().toISOString(),
  };
}
