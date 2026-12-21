/** Staff papers. Contract: backend docs/SALARY_SLIPS_AND_DOCUMENTS.md. */
export type ReviewState = 'PENDING' | 'VERIFIED' | 'REJECTED';

export type RequestState = 'OPEN' | 'FULFILLED' | 'CANCELLED';

/** One of the signed-in person's own documents (`GET /me/documents`). */
export interface MyDocument {
  id: string;
  documentTypeId: string;
  documentTypeName: string;
  fileName: string;
  contentType: string | null;
  sizeBytes: number | null;
  uploadedAt: string;
  uploadedByMe: boolean;
  reviewState: ReviewState | string;
  rejectionReason: string | null;
  hrComment: string | null;
  canReplace: boolean;
}

export interface MyDocumentCategory {
  documentTypeId: string;
  typeName: string;
  mandatory: boolean;
  canUpload: boolean;
  /** HR's open request for this category, if any. */
  request: { id: string; note: string | null; requestedAt: string } | null;
  documents: MyDocument[];
}

export interface MyDocuments {
  categories: MyDocumentCategory[];
}

/** A row of HR's list across employees (`GET /employee-documents`). */
export interface StaffDocument {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  documentTypeId: string;
  documentTypeName: string;
  fileName: string;
  contentType: string | null;
  sizeBytes: number | null;
  uploadedAt: string;
  uploadedByName: string | null;
  reviewState: ReviewState | string;
  rejectionReason: string | null;
  hrComment: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  remarks: string | null;
}

export interface StaffDocumentQuery {
  employeeId?: string;
  documentTypeId?: string;
  state?: ReviewState;
  page?: number;
  size?: number;
}

export interface DocumentRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  documentTypeId: string;
  documentTypeName: string;
  note: string | null;
  requestedByName: string | null;
  requestedAt: string;
  requestState: RequestState | string;
  fulfilledDocumentId: string | null;
}
