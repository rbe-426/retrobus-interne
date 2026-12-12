export function insuranceFormValues(data) {
  return {
    ...(data || {}),
    dateValidityStart: data?.dateValidityStart?.slice(0, 10) || '',
    dateValidityEnd: data?.dateValidityEnd?.slice(0, 10) || ''
  };
}

export function insuranceStatus(data) {
  if (data?.isActive) return 'ok';
  if (data?.dateValidityEnd) return 'expired';
  return data?.attestationPath ? 'incomplete' : 'missing';
}

export function downloadAdministrativePdf(stored, filename, baseURL = '') {
  if (typeof stored !== 'string' || !stored.trim()) {
    throw new Error('Aucun PDF enregistré.');
  }
  let objectUrl;
  let link;
  try {
    let href;
    if (/^https?:\/\//i.test(stored)) href = stored;
    else if (/^\/uploads\//.test(stored)) href = `${baseURL}${stored}`;
    else {
      const base64 = stored.startsWith('data:') ? stored.split(',')[1] : stored;
      const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
      objectUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      href = objectUrl;
    }
    link = document.createElement('a');
    link.href = href;
    link.download = filename;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
  } finally {
    link?.remove();
    if (objectUrl) setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  }
}

export function readAdministrativePdf(file) {
  return new Promise((resolve, reject) => {
    if (!file?.size || (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf')) {
      reject(new Error('Sélectionnez un fichier PDF non vide.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = typeof reader.result === 'string' ? reader.result.split(',')[1] : '';
      if (!base64) {
        reject(new Error(`Le PDF ${file.name} est illisible.`));
        return;
      }
      resolve(base64);
    };
    reader.onerror = () => reject(new Error(`Lecture impossible : ${file.name}`));
    reader.onabort = () => reject(new Error(`Lecture annulée : ${file.name}`));
    reader.readAsDataURL(file);
  });
}
