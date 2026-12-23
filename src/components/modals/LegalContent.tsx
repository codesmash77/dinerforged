export type LegalType = 'privacy' | 'terms';

export const legalTitle = {
  privacy: 'Privacy Policy',
  terms: 'Terms & Conditions',
} as const;

export function LegalContent({ type, heading = 'h2' }: { type: LegalType; heading?: 'h2' | 'h3' }) {
  const isPrivacy = type === 'privacy';
  const SectionHeading = heading;
  return (
    <div className="df-legal-copy">
      {isPrivacy ? (
        <>
          <div>
            <p>Last updated: October 2026</p>
            <p>
              Dinerforged ("we", "our", or "us") respects your privacy. This Privacy Policy explains how our Progressive Web Application handles your information when you use our local-first culinary application and optional Google Drive cloud sync features.
            </p>
          </div>

          <div>
            <SectionHeading>1. Data Storage & Local-First Architecture</SectionHeading>
            <p>
              All your custom recipes, meal plans, and pantry lists are stored locally on your device using browser storage. We do not collect, store, or monetize your personal culinary data on external servers.
            </p>
          </div>

          <div>
            <SectionHeading>2. Google Drive Integration</SectionHeading>
            <p>
              If you choose to use our optional Google Drive Cloud Sync feature, Dinerforged requests access strictly via the restricted <code>drive.file</code> OAuth scope. This means Dinerforged can only read, create, and modify dedicated backup files (<code>dinerforged-backup.json</code>) created by the application itself. We never access, scan, or store any other files in your Google Drive.
            </p>
          </div>

          <div>
            <SectionHeading>3. Third-Party AI Services</SectionHeading>
            <p>
              When utilizing optional AI features (such as the AI Chef or Recipe OCR parser), the online request forwards your question or recipe input to the configured OpenRouter service. Local Chef tips, structured/clear spoken text parsing, and offline reference dish templates do not use this service. A local reference recipe is selected by you, not detected from the photo. If you choose Cloud reply or online recipe extraction, avoid including personal information. OpenRouter’s terms govern its processing.
            </p>
          </div>
        </>
      ) : (
        <>
          <div>
            <p>Last updated: October 2026</p>
            <p>
              Welcome to Dinerforged. By accessing or using our application, you agree to be bound by these Terms of Service.
            </p>
          </div>

          <div>
            <SectionHeading>1. Acceptance of Terms</SectionHeading>
            <p>
              Dinerforged is provided as an offline-capable Progressive Web App for personal culinary planning, recipe management, and cooking guidance.
            </p>
          </div>

          <div>
            <SectionHeading>2. User Responsibilities & Backups</SectionHeading>
            <p>
              Because Dinerforged is built on a local-first architecture, you are responsible for maintaining backups of your local data. While we provide local backup files and optional Google Drive tools, we are not liable for any data loss resulting from cleared browser storage or local device failures.
            </p>
          </div>

          <div>
            <SectionHeading>3. Disclaimer of Warranties</SectionHeading>
            <p>
              Cooking times, food science computations, and nutritional estimators provided by Dinerforged are for informational and educational purposes. Always verify internal food temperatures and safety guidelines independently.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
