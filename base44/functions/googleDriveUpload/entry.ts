import { createClientFromRequest } from 'npm:@base44/sdk@0.8.4';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user || user.role !== 'admin') {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { file, folder_type, file_name } = await req.json();
    
    if (!file || !folder_type) {
      return Response.json({ error: 'File and folder_type are required' }, { status: 400 });
    }

    // Get Google Drive access token
    const accessToken = await base44.asServiceRole.connectors.getAccessToken('googledrive');

    // Get or create folder IDs from admin settings
    let publicFolderId = user.gdrive_public_folder_id;
    let backupFolderId = user.gdrive_backup_folder_id;

    // Create Public folder if it doesn't exist
    if (!publicFolderId && folder_type === 'public') {
      const createFolderResponse = await fetch('https://www.googleapis.com/drive/v3/files', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: 'OrderFlow - Public Images',
          mimeType: 'application/vnd.google-apps.folder'
        })
      });

      const folderData = await createFolderResponse.json();
      publicFolderId = folderData.id;

      // Save folder ID to admin user
      await base44.asServiceRole.entities.User.update(user.id, {
        gdrive_public_folder_id: publicFolderId
      });
    }

    // Create Backup folder if it doesn't exist
    if (!backupFolderId && folder_type === 'backup') {
      const createFolderResponse = await fetch('https://www.googleapis.com/drive/v3/files', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: 'OrderFlow - Backups',
          mimeType: 'application/vnd.google-apps.folder'
        })
      });

      const folderData = await createFolderResponse.json();
      backupFolderId = folderData.id;

      // Save folder ID to admin user
      await base44.asServiceRole.entities.User.update(user.id, {
        gdrive_backup_folder_id: backupFolderId
      });
    }

    const folderId = folder_type === 'public' ? publicFolderId : backupFolderId;

    // Decode base64 file
    const fileBuffer = Uint8Array.from(atob(file), c => c.charCodeAt(0));

    // Upload file to Google Drive
    const metadata = {
      name: file_name || `file_${Date.now()}`,
      parents: [folderId]
    };

    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('file', new Blob([fileBuffer]));

    const uploadResponse = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`
      },
      body: form
    });

    const uploadedFile = await uploadResponse.json();

    // Make file publicly accessible if it's in public folder
    if (folder_type === 'public') {
      await fetch(`https://www.googleapis.com/drive/v3/files/${uploadedFile.id}/permissions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          role: 'reader',
          type: 'anyone'
        })
      });
    }

    // Get shareable link
    const fileUrl = `https://drive.google.com/uc?id=${uploadedFile.id}&export=download`;

    return Response.json({
      success: true,
      file_id: uploadedFile.id,
      file_url: fileUrl,
      file_name: uploadedFile.name,
      folder_type
    });

  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});