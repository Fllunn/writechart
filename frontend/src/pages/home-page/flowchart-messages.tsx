interface Message {
  readonly message: string;
}

interface FlowchartMessagesProps {
  readonly errors: readonly Message[];
  readonly warnings: readonly Message[];
}

/** Ошибки и предупреждения построения под схемой. */
export function FlowchartMessages({ errors, warnings }: FlowchartMessagesProps) {
  return (
    <>
      {errors.length > 0 && (
        <ul aria-label="Ошибки" className="flex flex-col gap-1 text-sm text-destructive">
          {errors.map((error) => (
            <li key={error.message}>{error.message}</li>
          ))}
        </ul>
      )}
      {warnings.length > 0 && (
        <ul aria-label="Предупреждения" className="flex flex-col gap-1 text-sm text-amber-800">
          {warnings.map((warning) => (
            <li key={warning.message}>{warning.message}</li>
          ))}
        </ul>
      )}
    </>
  );
}
