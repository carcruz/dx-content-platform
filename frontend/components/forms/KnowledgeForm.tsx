'use client';

import { useEffect, useRef, useState } from 'react';
import type { KnowledgeDetail, Term } from '@/lib/api/types';
import {
  IMAGE_MAX_BYTES,
  knowledgeInputSchema,
  splitTags,
  type KnowledgeInput,
} from '@/lib/api/write-schemas';
import { describedBy, Field, FieldError } from './Field';
import { ErrorSummary, type SummaryError } from './ErrorSummary';

type Errors = Record<string, string>;
interface ApiErrorBody {
  error?: {
    status?: number;
    code?: string;
    message?: string;
    details?: { field: string; message: string }[];
  };
}

// API field (zod path or 422 detail) -> the control that receives focus, in page order.
const TARGET: Record<string, string> = {
  title: 'title',
  summary: 'summary',
  body: 'body',
  categoryId: 'categoryId',
  tagNames: 'tagNames',
  contentOwner: 'contentOwner',
  featuredImage: 'featuredImage',
  'featuredImage.id': 'featuredImage',
  'featuredImage.alt': 'featuredImageAlt',
  supportingDocumentId: 'supportingDocument',
  accessLevel: 'accessLevel-public',
  status: 'status-draft',
  publishedAt: 'publishedAt',
};
const ORDER = Object.keys(TARGET);
const fieldOf = (path: string) => (path.startsWith('tagNames') ? 'tagNames' : path);

// Stands in for the upload id during client validation, before the file is uploaded.
const PENDING_UPLOAD = '00000000-0000-4000-8000-000000000000';

const today = () => new Date().toISOString().slice(0, 10);

const SUMMARY_MAX = 1000;

/** The submit button says what will happen, with the same verb the confirmation uses. */
export function submitLabel(status: string, item?: Pick<KnowledgeDetail, 'status'>): string {
  if (status === 'draft') return 'Save draft';
  return item?.status === 'published' ? 'Save changes' : 'Publish';
}

/**
 * Create and edit form for Knowledge Content (S10). Same zod schema as the API (S08).
 * Errors show on blur and on submit; on submit an error summary takes focus. Server
 * 422 details land on the same fields; other failures are announced in an alert.
 */
export function KnowledgeForm({
  categories,
  item,
}: {
  categories: Term[];
  /** Present when editing: the form is prefilled and saves with PATCH. */
  item?: KnowledgeDetail;
}) {
  const form = useRef<HTMLFormElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [showSummary, setShowSummary] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [image, setImage] = useState<{ file: File; preview: string } | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [focusSummary, setFocusSummary] = useState(0);
  const [status, setStatus] = useState<string>(item?.status ?? 'draft');
  const [summaryLength, setSummaryLength] = useState(item?.summary.length ?? 0);
  const dirty = useRef(false);
  const leaving = useRef(false);

  useEffect(() => {
    if (focusSummary) summary.current?.focus();
  }, [focusSummary]);
  useEffect(() => () => (image ? URL.revokeObjectURL(image.preview) : undefined), [image]);

  // Unsaved changes: the browser asks before the page is left (reload, back, Cancel).
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirty.current || leaving.current) return;
      event.preventDefault();
      event.returnValue = ''; // older browsers need it to show the prompt
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  /** Any edit marks the form unsaved; the summary also updates its character count. */
  function onFormInput(event: React.FormEvent<HTMLFormElement>) {
    dirty.current = true;
    const target = event.target as HTMLInputElement | HTMLTextAreaElement;
    if (target.name === 'summary') setSummaryLength(target.value.length);
    if (target.name === 'status') setStatus(target.value);
  }

  const existingImage = item?.featuredImage && !removeImage && !image ? item.featuredImage : null;

  /** The API input as the form currently stands (uploads not done yet). */
  function readInput(): Record<string, unknown> {
    const data = new FormData(form.current!);
    const str = (k: string) => String(data.get(k) ?? '');
    const input: Record<string, unknown> = {
      title: str('title'),
      summary: str('summary'),
      body: str('body'),
      categoryId: str('categoryId'),
      tagNames: splitTags(str('tagNames')),
      contentOwner: str('contentOwner'),
      publishedAt: str('publishedAt'),
      accessLevel: data.get('accessLevel') ?? undefined,
      status: data.get('status') ?? undefined,
    };
    if (image) input.featuredImage = { id: PENDING_UPLOAD, alt: str('featuredImageAlt') };
    return input;
  }

  function validate(): Errors {
    const result = knowledgeInputSchema.safeParse(readInput());
    const found: Errors = {};
    if (!result.success) {
      for (const issue of result.error.issues) {
        const key = fieldOf(issue.path.join('.'));
        found[key] ??= issue.message;
      }
    }
    const pdf = form.current?.querySelector<HTMLInputElement>('#supportingDocument')?.files?.[0];
    if (pdf && pdf.type && pdf.type !== 'application/pdf') {
      found.supportingDocumentId = 'Choose a PDF file';
    }
    return found;
  }

  /** On blur: show or clear the error of that one field only. */
  const blur = (field: string) => {
    const found = validate();
    setErrors((prev) => {
      const next = { ...prev };
      if (found[field]) next[field] = found[field];
      else delete next[field];
      return next;
    });
  };

  function fail(found: Errors) {
    setErrors(found);
    setShowSummary(true);
    setFocusSummary((n) => n + 1);
  }

  async function upload(path: string, file: File): Promise<{ id: string } | ApiErrorBody> {
    const body = new FormData();
    body.append('file', file);
    const res = await fetch(`/api/v1/uploads/${path}`, { method: 'POST', body });
    return (await res.json().catch(() => ({ error: { status: res.status } }))) as
      { id: string } | ApiErrorBody;
  }

  /** Non-field failures: announced in the alert region. */
  function announce(err: ApiErrorBody['error'] | undefined) {
    const status = err?.status ?? 0;
    setAlert(
      status === 401
        ? 'Your session has expired. Sign in again, then save.'
        : status === 403
          ? 'You do not have permission to save content.'
          : status === 503 || status >= 500 || status === 0
            ? 'The content service is unavailable. Your changes were not saved; try again in a minute.'
            : (err?.message ?? 'Saving failed.'),
    );
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setAlert(null);
    const found = validate();
    if (Object.keys(found).length) return fail(found);
    setErrors({});
    setShowSummary(false);
    setBusy(true);
    let navigating = false;
    try {
      const input = readInput() as unknown as KnowledgeInput & Record<string, unknown>;
      const data = new FormData(form.current!);

      if (image) {
        const up = await upload('images', image.file);
        if (!('id' in up)) {
          const err = up.error;
          if (err?.status === 413 || err?.status === 415 || err?.status === 422) {
            return fail({ featuredImage: err.message ?? 'The image was rejected' });
          }
          return announce(err);
        }
        input.featuredImage = { id: up.id, alt: String(data.get('featuredImageAlt')).trim() };
      } else if (item && removeImage) {
        input.featuredImage = null;
      } else {
        delete input.featuredImage;
      }

      const pdf = data.get('supportingDocument');
      if (pdf instanceof File && pdf.size > 0) {
        const up = await upload('documents', pdf);
        if (!('id' in up)) {
          const err = up.error;
          if (err?.status === 413 || err?.status === 415 || err?.status === 422) {
            return fail({ supportingDocumentId: err.message ?? 'The document was rejected' });
          }
          return announce(err);
        }
        input.supportingDocumentId = up.id;
      }

      const res = await fetch(item ? `/api/v1/knowledge/${item.id}` : '/api/v1/knowledge', {
        method: item ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const body = (await res.json().catch(() => null)) as
        ({ data?: { id: string } } & ApiErrorBody) | null;
      if (res.ok && body?.data?.id) {
        navigating = true; // stays busy until the page changes: no double submit
        leaving.current = true; // saved: no unsaved-changes prompt
        // A full load, so every server-rendered part shows the saved state.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign(`/knowledge/${body.data.id}?saved=${item ? 'updated' : 'created'}`);
        return;
      }
      if (res.status === 422 && body?.error?.details?.length) {
        const server: Errors = {};
        for (const d of body.error.details) server[fieldOf(d.field)] ??= d.message;
        return fail(server);
      }
      announce(body?.error ?? { status: res.status });
    } catch {
      announce(undefined);
    } finally {
      if (!navigating) setBusy(false);
    }
  }

  const summaryErrors: SummaryError[] = showSummary
    ? Object.entries(errors)
        .sort(([a], [b]) => ORDER.indexOf(a) - ORDER.indexOf(b))
        .map(([field, message]) => ({ target: TARGET[field] ?? 'title', message }))
    : [];

  const radio = (name: 'accessLevel' | 'status', options: [string, string, string?][]) => {
    const legend = name === 'accessLevel' ? 'Access level' : 'Publication status';
    const current = item?.[name];
    return (
      <fieldset className="vf-form__fieldset kh-field kh-radios">
        <legend className="vf-form__legend">
          {legend}
          <span className="kh-field__required"> (required)</span>
        </legend>
        {options.map(([value, label, help]) => (
          <div className="kh-radio" key={value}>
            <input
              type="radio"
              id={`${name}-${value}`}
              name={name}
              value={value}
              defaultChecked={current ? current === value : value === options[0]![0]}
              className="kh-radio__input"
              {...describedBy(name, undefined, errors[name])}
              onBlur={() => blur(name)}
            />
            <label htmlFor={`${name}-${value}`} className="kh-radio__label">
              {label}
              {help && <span className="kh-radios__help"> {help}</span>}
            </label>
          </div>
        ))}
        <FieldError id={name} error={errors[name]} />
      </fieldset>
    );
  };

  const imageError = errors.featuredImage ?? errors['featuredImage.id'];

  return (
    <form
      ref={form}
      className="vf-form kh-form"
      noValidate
      onSubmit={onSubmit}
      onInput={onFormInput}
      onChange={onFormInput}
      aria-busy={busy}
    >
      <ErrorSummary ref={summary} errors={summaryErrors} />
      <div role="alert" className={alert ? 'kh-alert kh-alert--error' : undefined}>
        {alert && <p>{alert}</p>}
      </div>

      <h2 className="kh-form__section">Content</h2>
      <Field
        id="title"
        name="title"
        label="Title"
        required
        defaultValue={item?.title}
        error={errors.title}
        onBlur={() => blur('title')}
      />
      <Field
        as="textarea"
        id="summary"
        name="summary"
        label="Summary"
        required
        rows={3}
        hint={`One or two sentences shown in listings. ${summaryLength} of ${SUMMARY_MAX} characters.`}
        defaultValue={item?.summary}
        error={errors.summary}
        onBlur={() => blur('summary')}
      />
      <Field
        as="textarea"
        id="body"
        name="body"
        label="Body"
        required
        rows={12}
        hint={
          <>
            Basic HTML: <code>&lt;p&gt;</code>, <code>&lt;h2&gt;</code>, <code>&lt;ul&gt;</code>,{' '}
            <code>&lt;a href&gt;</code>, <code>&lt;strong&gt;</code>. Anything else is removed.
          </>
        }
        defaultValue={item?.body}
        error={errors.body}
        onBlur={() => blur('body')}
      />
      <h2 className="kh-form__section">Details</h2>
      <Field
        as="select"
        id="categoryId"
        name="categoryId"
        label="Category"
        required
        defaultValue={item?.category.id ?? ''}
        error={errors.categoryId}
        onBlur={() => blur('categoryId')}
      >
        <option value="">Choose a category</option>
        {categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Field>
      <Field
        id="tagNames"
        name="tagNames"
        label="Tags"
        hint="Separate tags with commas, for example: genomics, data quality. At most 10."
        defaultValue={item?.tags.map((t) => t.name).join(', ')}
        error={errors.tagNames}
        onBlur={() => blur('tagNames')}
      />
      <Field
        id="contentOwner"
        name="contentOwner"
        label="Content owner"
        required
        hint="The team or person responsible for this content."
        defaultValue={item?.contentOwner}
        error={errors.contentOwner}
        onBlur={() => blur('contentOwner')}
      />
      <h2 className="kh-form__section">Files</h2>
      <fieldset className="vf-form__fieldset kh-field">
        <legend className="vf-form__legend">Featured image</legend>
        {existingImage && (
          <div className="kh-image-preview">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={existingImage.url} alt={existingImage.alt} />
            <p className="vf-form__helper">Current image. Alt text: {existingImage.alt}</p>
            <button
              type="button"
              className="vf-button vf-button--secondary vf-button--sm"
              onClick={() => setRemoveImage(true)}
            >
              Remove image
            </button>
          </div>
        )}
        {item?.featuredImage && removeImage && !image && (
          <p className="vf-form__helper" role="status">
            The image will be removed when you save.{' '}
            <button
              type="button"
              className="vf-button vf-button--tertiary vf-button--sm"
              onClick={() => setRemoveImage(false)}
            >
              Keep image
            </button>
          </p>
        )}
        <div className={`vf-form__item kh-field${imageError ? ' kh-field--invalid' : ''}`}>
          <label className="vf-form__label" htmlFor="featuredImage">
            {item?.featuredImage ? 'Replace image' : 'Image file'}
          </label>
          <p id="featuredImage-hint" className="vf-form__helper">
            PNG, JPEG or WebP, at most {IMAGE_MAX_BYTES / 1024 / 1024} MB.
          </p>
          <input
            type="file"
            id="featuredImage"
            name="featuredImage"
            accept="image/png,image/jpeg,image/webp"
            className="vf-form__input kh-file"
            {...describedBy('featuredImage', true, imageError)}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              setErrors((prev) => {
                const next = { ...prev };
                delete next.featuredImage;
                delete next['featuredImage.id'];
                return next;
              });
              setImage(file ? { file, preview: URL.createObjectURL(file) } : null);
            }}
          />
          <FieldError id="featuredImage" error={imageError} />
        </div>
        {image && (
          <div className="kh-image-preview">
            {/* A local preview of the chosen file (blob: URL); its alt text is the field below. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.preview} alt="Preview of the chosen image" />
          </div>
        )}
        {image && (
          <Field
            id="featuredImageAlt"
            name="featuredImageAlt"
            label="Image alt text"
            required
            hint="Describe the image for people who cannot see it."
            error={errors['featuredImage.alt']}
            onBlur={() => blur('featuredImage.alt')}
          />
        )}
      </fieldset>

      <div
        className={`vf-form__item kh-field${errors.supportingDocumentId ? ' kh-field--invalid' : ''}`}
      >
        <label className="vf-form__label" htmlFor="supportingDocument">
          Supporting document (PDF)
        </label>
        <p id="supportingDocument-hint" className="vf-form__helper">
          {item?.supportingDocument
            ? `Current: ${item.supportingDocument.filename}. Choose a file to replace it. `
            : ''}
          PDF only, at most 10 MB.
        </p>
        <input
          type="file"
          id="supportingDocument"
          name="supportingDocument"
          accept="application/pdf"
          className="vf-form__input kh-file"
          {...describedBy('supportingDocument', true, errors.supportingDocumentId)}
        />
        <FieldError id="supportingDocument" error={errors.supportingDocumentId} />
      </div>

      <h2 className="kh-form__section">Publishing</h2>
      {radio('accessLevel', [
        ['public', 'Public', '(anyone can read it)'],
        ['restricted', 'Signed-in only', '(readers must sign in)'],
      ])}
      {radio('status', [
        ['draft', 'Draft', '(only editors can see it)'],
        ['published', 'Published'],
      ])}
      <Field
        id="publishedAt"
        name="publishedAt"
        type="date"
        label="Published date"
        required
        hint="The date readers see. For a draft, the date it is meant to go out."
        defaultValue={item?.publishedAt ?? today()}
        error={errors.publishedAt}
        onBlur={() => blur('publishedAt')}
      />

      <p className="kh-form__actions">
        <button
          type="submit"
          className="vf-button vf-button--primary"
          disabled={busy}
          aria-disabled={busy}
        >
          {busy ? 'Saving…' : submitLabel(status, item)}
        </button>
        {/* A full page load (not client navigation), so unsaved changes still prompt. */}
        <a className="vf-link kh-form__cancel" href={item ? `/knowledge/${item.id}` : '/editor'}>
          Cancel
        </a>
      </p>
    </form>
  );
}
