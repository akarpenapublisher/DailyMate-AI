import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

const PROJECT_ID = firebaseConfig.projectId;
const DATABASE_ID = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || '(default)';

const BASE_URL = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;

type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(val: FirestoreValue): unknown {
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) return (val.arrayValue.values ?? []).map(fromFirestoreValue);
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields ?? {})) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}

export function decodeFirestoreDoc(doc: { name: string; fields?: Record<string, FirestoreValue> }) {
  const id = doc.name.split('/').pop() ?? '';
  const data: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(doc.fields ?? {})) {
    data[k] = fromFirestoreValue(v);
  }
  return data;
}

export async function runOwnerQuery(
  collectionName: string,
  ownerId: string,
  idToken: string,
  maxRows = 50
) {
  const queryUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents:runQuery`;
  const res = await fetch(queryUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: collectionName }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'ownerId' },
            op: 'EQUAL',
            value: { stringValue: ownerId },
          },
        },
        limit: maxRows,
      },
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firestore query error (${res.status}): ${text}`);
  }
  const rows = (await res.json()) as Array<{ document?: { name: string; fields?: Record<string, FirestoreValue> } }>;
  return rows.filter((r) => r.document).map((r) => decodeFirestoreDoc(r.document!));
}

export async function commitCreateWithServerTime(
  collectionName: string,
  docId: string,
  fieldsObj: Record<string, unknown>,
  idToken: string,
  includeUpdatedAt = true
) {
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents:commit`;
  const docPath = `projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents/${collectionName}/${docId}`;
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(fieldsObj)) {
    if (v !== undefined && k !== 'createdAt' && k !== 'updatedAt') {
      fields[k] = toFirestoreValue(v);
    }
  }
  const fieldTransforms: Array<{ fieldPath: string; setToServerValue: string }> = [
    { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
  ];
  if (includeUpdatedAt) {
    fieldTransforms.push({ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' });
  }

  const res = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          currentDocument: { exists: false },
          update: {
            name: docPath,
            fields,
          },
          updateTransforms: fieldTransforms,
        },
      ],
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firestore create error (${res.status}): ${text}`);
  }
  return { id: docId, ...fieldsObj };
}

export async function patchFirestoreDoc(
  collectionName: string,
  docId: string,
  updates: Record<string, unknown>,
  idToken: string
) {
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents:commit`;
  const docPath = `projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents/${collectionName}/${docId}`;
  const fields: Record<string, FirestoreValue> = {};
  const updateMaskPaths: string[] = [];
  for (const [k, v] of Object.entries(updates)) {
    if (v !== undefined && k !== 'id' && k !== 'ownerId' && k !== 'createdAt' && k !== 'updatedAt') {
      fields[k] = toFirestoreValue(v);
      updateMaskPaths.push(k);
    }
  }

  const res = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          currentDocument: { exists: true },
          update: {
            name: docPath,
            fields,
          },
          updateMask: { fieldPaths: updateMaskPaths },
          updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
        },
      ],
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firestore update error (${res.status}): ${text}`);
  }
  return { id: docId, ...updates };
}

export async function deleteFirestoreDoc(collectionName: string, docId: string, idToken: string) {
  const url = `${BASE_URL}/${collectionName}/${docId}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Firestore delete error (${res.status}): ${text}`);
  }
  return { deleted: true, id: docId };
}
