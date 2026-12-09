/** Ids of a field's hint and error, for aria-describedby. */
export const hintId = (id: string) => `${id}-hint`;
export const errorId = (id: string) => `${id}-error`;

/** `aria-describedby` and `aria-invalid` for a control with an optional hint and error. */
export function describedBy(id: string, hint?: React.ReactNode, error?: string) {
  const ids = [hint ? hintId(id) : null, error ? errorId(id) : null].filter(Boolean);
  return {
    'aria-describedby': ids.length ? ids.join(' ') : undefined,
    'aria-invalid': error ? (true as const) : undefined,
  };
}

/** The visible error text under a control (VF form helper styling). */
export function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={errorId(id)} className="vf-form__helper vf-form__helper--error kh-field-error">
      <span className="vf-u-sr-only">Error: </span>
      {error}
    </p>
  );
}

type Common = {
  id: string;
  name: string;
  label: string;
  hint?: React.ReactNode;
  error?: string;
  required?: boolean;
  defaultValue?: string;
  onBlur?: () => void;
};

type InputProps = Common & {
  as?: 'input';
  type?: 'text' | 'password' | 'date';
  autoComplete?: string;
};
type TextAreaProps = Common & { as: 'textarea'; rows?: number };
type SelectProps = Common & { as: 'select'; children: React.ReactNode };

/**
 * One labelled form control (WCAG 2.2 AA): a visible <label>, an optional hint, and an
 * error linked through aria-describedby and flagged with aria-invalid.
 */
export function Field(props: InputProps | TextAreaProps | SelectProps) {
  const { id, name, label, hint, error, required, defaultValue, onBlur } = props;
  const a11y = describedBy(id, hint, error);
  const common = { id, name, defaultValue, onBlur, required, ...a11y };
  return (
    <div className={`vf-form__item kh-field${error ? ' kh-field--invalid' : ''}`}>
      <label className="vf-form__label" htmlFor={id}>
        {label}
        {required && <span className="kh-field__required"> (required)</span>}
      </label>
      {hint && (
        <p id={hintId(id)} className="vf-form__helper">
          {hint}
        </p>
      )}
      {props.as === 'textarea' ? (
        <textarea {...common} rows={props.rows ?? 4} className="vf-form__textarea" />
      ) : props.as === 'select' ? (
        <select {...common} className="vf-form__select">
          {props.children}
        </select>
      ) : (
        <input
          {...common}
          type={props.type ?? 'text'}
          autoComplete={props.autoComplete}
          className="vf-form__input"
        />
      )}
      <FieldError id={id} error={error} />
    </div>
  );
}
