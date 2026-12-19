export default function FormInput({
  id,
  name,
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  error,
  helpText,
  required = false,
  disabled = false,
  min,
  max,
  autoComplete,
}) {
  const inputId = id || name;

  return (
    <div className="mb-3">
      {label && (
        <label htmlFor={inputId} className="form-label fw-medium text-dark">
          {label}
          {required && <span className="text-danger ms-1">*</span>}
        </label>
      )}
      <input
        id={inputId}
        name={name}
        type={type}
        className={`form-control${error ? ' is-invalid' : ''}`}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        min={min}
        max={max}
        autoComplete={autoComplete}
      />
      {error && <div className="invalid-feedback d-block">{error}</div>}
      {!error && helpText && <div className="form-text text-muted">{helpText}</div>}
    </div>
  );
}
