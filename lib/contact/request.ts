/**
 * Shoot-request contract for the Web3Forms Free direct submission.
 *
 * Framework-free pure module: field types, verbatim notices, trimmed
 * validator, explicit-key payload builder and a typed direct-fetch helper.
 * The React form owns state/rendering; this module never touches the DOM,
 * imports no React/backend modules and reads no secrets.
 *
 * Binding contract (field order/labels, four verbatim notices, payload keys,
 * 20s abort, no-auto-retry, token one-use semantics for the caller) is
 * enforced by `tests/contact/request.test.ts` and `tests/contact/contact.spec.ts`;
 * policy lives in `docs/contact.md`.
 */

type FieldDefinition = {
  key: string;
  label: string;
  type: 'text' | 'email' | 'tel' | 'date' | 'time' | 'textarea';
  required: boolean;
  autoComplete?: string;
};

/** Ten public user fields in display order. */
export const REQUEST_FIELDS = [
  { key: 'applicant', label: '申請單位/申請人', type: 'text', required: true, autoComplete: 'organization' },
  { key: 'eventName', label: '活動名稱', type: 'text', required: true },
  { key: 'email', label: 'Email', type: 'email', required: true, autoComplete: 'email' },
  { key: 'phone', label: '電話號碼（非必填）', type: 'tel', required: false, autoComplete: 'tel' },
  { key: 'otherContact', label: '其他聯絡方式（建議填寫以利快速溝通）', type: 'text', required: false },
  { key: 'eventDate', label: '活動日期', type: 'date', required: true },
  { key: 'startTime', label: '活動開始時間', type: 'time', required: true },
  { key: 'endTime', label: '活動結束時間', type: 'time', required: true },
  { key: 'eventDetails', label: '活動性質與詳情', type: 'textarea', required: true },
  { key: 'notes', label: '備註（非必填）', type: 'textarea', required: false },
] as const satisfies readonly FieldDefinition[];

type RequestField = (typeof REQUEST_FIELDS)[number];
export type FieldKey = RequestField['key'];
export const REQUIRED_FIELDS = REQUEST_FIELDS.filter((field) => field.required).map((field) => field.key);

/** Raw visitor input; display values are kept as entered. */
export type ShootRequestValues = Record<FieldKey, string>;
export const EMPTY_REQUEST_VALUES = Object.fromEntries(REQUEST_FIELDS.map(({ key }) => [key, ''])) as ShootRequestValues;

/** Introductory copy shown above the request notices. */
export const NOTICES_INTRO = '以下為接拍申請須知，請仔細閱讀後再申請，感謝理解' as const;

/** Four request notices, verbatim from the original public form. */
export const NOTICES: readonly [string, string, string, string] = [
  '申請期限：請於活動7天以前完成申請，我們會在活動五天前告知能否協拍',
  '接拍價格：我方會依據詳細情況提供報價，價格確認以雙方協商為準',
  '作品繳交：拍攝包含基本照片後製，視活動性質在活動前會告知繳交時間',
  '其他服務：若有特殊需求，例如縮短交稿期限、特殊後製、燈具準備等，需視情況另外討論'
] as const;

export const WEB3FORMS_ENDPOINT = 'https://api.web3forms.com/submit' as const;
export const WEB3FORMS_SUBJECT = 'NEHS NEPC｜接拍申請' as const;
export const WEB3FORMS_FROM_NAME = 'NEHS NEPC 接拍申請' as const;

/**
 * Abort timeout for a submission POST in milliseconds.
 *
 * The caller owns the AbortController: start a 20s timer on submit, abort on
 * unmount/close, clear the timer on settle and ignore late results. Aborting
 * only stops the local wait; it does not undo a provider-side acceptance.
 * Never auto-retry a POST; every resend needs an explicit submit.
 */
export const REQUEST_TIMEOUT_MS = 20_000 as const;

/** Keyed validation errors; absent key means that field is valid. */
export type RequestErrors = Partial<Record<FieldKey | 'botcheck', string>>;

// Match HTML email address syntax and preserve the form's requirement for a dotted domain.
const EMAIL_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/i;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

function isRealCalendarDate(text: string): boolean {
  const match = DATE_PATTERN.exec(text);
  if (match === null) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  // Leap-year aware month length, no timezone conversion involved.
  const monthLength = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= monthLength;
}

export function validateRequestField(field: RequestField, raw: string): string | undefined {
  const value = raw.trim();
  if (!value) {
    if (!field.required) return;
    if (field.type === 'date' || field.type === 'time') return `請選擇${field.label}`;
    return field.type === 'email' ? '請填寫 Email' : `請填寫${field.label}`;
  }
  switch (field.type) {
    case 'email':
      if (!EMAIL_PATTERN.test(value)) return 'Email 格式不正確，請檢查後再試';
      break;
    case 'date':
      if (!DATE_PATTERN.test(value)) return '活動日期格式不正確，請使用 YYYY-MM-DD';
      if (!isRealCalendarDate(value)) return '活動日期不是有效的日期，請檢查後再試';
      break;
    case 'time':
      if (!TIME_PATTERN.test(value)) return `${field.label}格式不正確，請使用 HH:mm`;
      break;
  }
}

/** Compare local calendar days, even across a daylight saving transition. */
export function getEventDateWarning(value: string, today = new Date()): string | undefined {
  if (!isRealCalendarDate(value)) return;
  const eventDay = Date.parse(`${value}T00:00:00Z`);
  const todayDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const daysAhead = (eventDay - todayDay) / 86_400_000;
  if (daysAhead < 0) return '活動日期已過。接拍申請請於活動 7 天前提出。';
  if (daysAhead < 7) return '距活動不足 7 天。接拍申請請於活動 7 天前提出。';
}

/**
 * Validate request fields. Trims for validation (serialization trims the same
 * way) but never mutates the display values. Checks date/time syntax plus
 * real calendar date only: no timezone conversion, no past-date rejection,
 * no end-before-start rejection (cross-midnight stays representable).
 */
export function validateRequest(values: ShootRequestValues, options?: { botcheck?: boolean }): RequestErrors {
  const errors: RequestErrors = {};
  for (const field of REQUEST_FIELDS) {
    const error = validateRequestField(field, values[field.key]);
    if (error) errors[field.key] = error;
  }

  if (options?.botcheck === true) errors.botcheck = '驗證未通過，請重新整理後再試';

  return errors;
}

export interface PayloadMeta {
  accessKey: string;
  captchaToken: string;
  botcheck?: boolean;
}

/**
 * Exact JSON payload sent to Web3Forms. Explicit allowed keys only;
 * optional custom values are omitted when empty. `email` and `replyto`
 * always carry the same trimmed address.
 */
export interface Web3FormsPayload {
  access_key: string;
  subject: string;
  from_name: string;
  email: string;
  replyto: string;
  'h-captcha-response': string;
  botcheck: boolean;
  '申請單位/申請人': string;
  '活動名稱': string;
  '電話號碼'?: string;
  '其他聯絡方式'?: string;
  '活動日期': string;
  '活動開始時間': string;
  '活動結束時間': string;
  '活動性質與詳情': string;
  '備註'?: string;
}

export function buildPayload(values: ShootRequestValues, meta: PayloadMeta): Web3FormsPayload {
  const email = values.email.trim();
  const payload: Web3FormsPayload = {
    access_key: meta.accessKey,
    subject: WEB3FORMS_SUBJECT,
    from_name: WEB3FORMS_FROM_NAME,
    email,
    replyto: email,
    'h-captcha-response': meta.captchaToken,
    botcheck: meta.botcheck ?? false,
    '申請單位/申請人': values.applicant.trim(),
    '活動名稱': values.eventName.trim(),
    '活動日期': values.eventDate.trim(),
    '活動開始時間': values.startTime.trim(),
    '活動結束時間': values.endTime.trim(),
    '活動性質與詳情': values.eventDetails.trim()
  };
  const phone = values.phone.trim();
  const otherContact = values.otherContact.trim();
  const notes = values.notes.trim();
  if (phone !== '') payload['電話號碼'] = phone;
  if (otherContact !== '') payload['其他聯絡方式'] = otherContact;
  if (notes !== '') payload['備註'] = notes;
  return payload;
}

/**
 * Exhaustive submission outcome. Only `response.ok` AND a parsed object
 * with `success === true` is `accepted`; HTTP status plus the success
 * boolean govern every branch. Provider message strings are never trusted
 * or rendered; the caller shows local Chinese copy instead.
 */
export type SubmitResult =
  | { status: 'accepted' }
  | { status: 'rejected'; httpStatus: number }
  | { status: 'rate-limited'; httpStatus: number }
  | { status: 'network' }
  | { status: 'invalid-response'; httpStatus?: number }
  | { status: 'aborted' };

export interface SubmitDeps {
  fetchImpl: typeof fetch;
  signal?: AbortSignal;
}

function isAbort(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted === true) return true;
  return error instanceof DOMException && error.name === 'AbortError';
}

/**
 * POST an already-built payload to Web3Forms exactly once. The caller
 * injects `fetch` (tests) or passes the platform fetch, plus an
 * AbortSignal it aborts after REQUEST_TIMEOUT_MS or on unmount. A locally
 * tripped `botcheck` is rejected without issuing a request. Never retries.
 */
export async function submitRequest(payload: Web3FormsPayload, deps: SubmitDeps): Promise<SubmitResult> {
  if (payload.botcheck === true) {
    return { status: 'rejected', httpStatus: 400 };
  }

  let response: Response;
  try {
    response = await deps.fetchImpl(WEB3FORMS_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: deps.signal
    });
  } catch (error) {
    if (isAbort(error, deps.signal)) return { status: 'aborted' };
    return { status: 'network' };
  }

  if (!response.ok) {
    if (response.status === 429) return { status: 'rate-limited', httpStatus: 429 };
    return { status: 'rejected', httpStatus: response.status };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { status: 'invalid-response', httpStatus: response.status };
  }

  if (typeof body !== 'object' || body === null) {
    return { status: 'invalid-response', httpStatus: response.status };
  }
  const success = (body as { success?: unknown }).success;
  if (success === true) return { status: 'accepted' };
  if (success === false) return { status: 'rejected', httpStatus: response.status };
  return { status: 'invalid-response', httpStatus: response.status };
}
