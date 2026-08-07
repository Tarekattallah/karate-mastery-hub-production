# TODO — Frontend Logical Fixes After AI Model Integration

## Goal
Fix the 6 logical issues in the frontend that surfaced after integrating the AI Verification Engine.

- [x] 1. `verify-documents.tsx`: add `aiReport` + `processedImage` to `VerificationRequestData` type
- [x] 2. `verify-documents.tsx`: fix misleading "verifying the selfie" processing text
- [x] 3. `verify-documents.tsx`: add detailed AI report display (raw OCR text + field comparison)
- [x] 4. `_authenticated.admin.verification.tsx`: add `aiReport` + `processedImage` to `VerificationRequestItem`
- [x] 5. `_authenticated.admin.verification.tsx`: fix OCR Accuracy column to show real percentage
- [x] 6. `_authenticated.admin.verification.tsx`: add detailed AI report in detail modal (OCR + field comparison + corrected image)
- [x] 7. `_authenticated.dashboard.tsx`: add verification status banner/CTA
- [x] 8. Run `npm run build`, `npm run lint` — no errors
