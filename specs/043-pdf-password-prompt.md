# 043 PDF Password Prompt

Living spec for AI context. ADR: [docs/adr/043-pdf-password-prompt.md](../docs/adr/043-pdf-password-prompt.md)

## Overview & Requirements

Prompt users for a password when a bank statement PDF is encrypted. We will catch the `PasswordException` from `pdfjs-dist`, pause the parsing workflow to show a UI prompt in `StatementReconciliationView`, and retry the extraction with the provided password.

| ID | Requirement |
|----|-------------|
| FR-001 | The system MUST detect when a PDF file is encrypted/password-protected during the initial parsing phase. |
| FR-002 | The system MUST prompt the user to input a password when a protected PDF is detected. |
| FR-003 | The system MUST retry parsing the PDF using the provided password. |
| FR-004 | The system MUST handle incorrect passwords by informing the user and allowing them to try again. |

**Success**: SC-001 100% of password-protected PDFs successfully trigger the password prompt.; SC-002 Users can successfully parse protected PDFs with a valid password.

## Data Model

## Internal UI State (Frontend)
There are no database table changes or new D1 entities for this feature. The password state is purely ephemeral.
### `useStatementParser` hook state
```typescript
// New state to represent a paused parse job waiting for a password
type PasswordPromptState = {
  file: File;
  options: UseStatementParserOptions;
} | null;
// The hook will expose:
export function useStatementParser() {
  // ... existing state ...
  const [passwordPrompt, setPasswordPrompt] = useState<PasswordPromptState>(null);
  // New function to resume parsing:
  const submitPassword = async (password: string) => {
    // retries parseFile with the provided password
  };
  return {
    // ...
    passwordPrompt,
    submitPassword,
    cancelPasswordPrompt: () => setPasswordPrompt(null),
  };
}
```
### `PdfPasswordRequiredError`
A custom Error class (or a specific error name) thrown by `renderPdfPagesToImages` when `pdfjs-dist` rejects with a `PasswordException`.
```typescript
export class PdfPasswordRequiredError extends Error {
  constructor(message = "此 PDF 受密碼保護，請提供密碼。") {
    super(message);
    this.name = "PdfPasswordRequiredError";
  }
}
```

## API Contracts

No dedicated HTTP/API contract files for this feature (UI / client-local or covered by existing sync).

## Architecture & ADR Link

Kept entirely within the `import-bank-statement` feature slice, adhering to FSD principles.

Key decisions:
- **How `pdfjs-dist` handles passwords**: Catch `PasswordException` when calling `getDocument` and surface it to the UI.
- **State Management for the Password Flow**: Expand the `useStatementParser` hook to manage the password prompt state.

Full decision record: [docs/adr/043-pdf-password-prompt.md](../docs/adr/043-pdf-password-prompt.md).
