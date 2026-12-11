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
