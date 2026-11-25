/**
 * HTML-Renderer für den OAuth-Zwischen-Screen ("Read only" vs. "Read & Write").
 *
 * WAS: Erzeugt eine leichtgewichtige, eigenständige HTML-Seite, auf der Nutzer
 *      vor der Google-Weiterleitung entscheiden, ob ihre KI das Wiki nur lesen
 *      oder auch pflegen darf.
 * WARUM: Endnutzer vertrauen einer KI-Verbindung deutlich eher, wenn sie die
 *        Schreibrechte explizit freischalten können und klar sehen, dass keine
 *        Daten auf Fulcrum-Servern gespeichert werden.
 * WIE: Rendert pures, XSS-escaped HTML + inline CSS ohne externe Assets, sodass
 *      die Seite extrem schnell lädt und auch unter strenger CSP funktioniert.
 */

export interface ConsentPageProps {
	clientName: string;
	txToken: string;
	actionUrl: string;
}

/**
 * Escaped HTML-Sonderzeichen, damit Client-Namen aus Dynamic Client Registration
 * niemals HTML oder Skripte injizieren können.
 */
function escapeHtml(value: string): string {
	return value
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#39;");
}

/**
 * Rendert den Consent-Screen als vollständiges HTML-Dokument.
 */
export function renderConsentPage({
	clientName,
	txToken,
	actionUrl,
}: ConsentPageProps): string {
	const safeClient = escapeHtml(clientName);
	const safeTx = escapeHtml(txToken);
	const safeAction = escapeHtml(actionUrl);

	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1" />
	<title>Connect ${safeClient} to Fulcrum Wiki</title>
	<style>
		:root {
			color-scheme: light dark;
			--bg: #f6f7f9;
			--card: #ffffff;
			--text: #1c1e21;
			--muted: #5f6672;
			--border: #dcdfe5;
			--accent: #1a73e8;
			--accent-hover: #155ec0;
			--accent-soft: rgba(26, 115, 232, 0.08);
			--badge-bg: #eef2f7;
		}
		@media (prefers-color-scheme: dark) {
			:root {
				--bg: #111317;
				--card: #1a1d24;
				--text: #eef0f4;
				--muted: #a1a8b5;
				--border: #2c3240;
				--accent: #4d94ff;
				--accent-hover: #3581f5;
				--accent-soft: rgba(77, 148, 255, 0.14);
				--badge-bg: #242936;
			}
		}
		* { box-sizing: border-box; }
		body {
			margin: 0;
			min-height: 100vh;
			display: flex;
			align-items: center;
			justify-content: center;
			padding: 24px 16px;
			font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
			background: var(--bg);
			color: var(--text);
			line-height: 1.5;
		}
		.card {
			width: 100%;
			max-width: 480px;
			background: var(--card);
			border: 1px solid var(--border);
			border-radius: 14px;
			padding: 28px;
			box-shadow: 0 8px 30px rgba(0, 0, 0, 0.08);
		}
		.brand {
			font-size: 13px;
			font-weight: 600;
			letter-spacing: 0.04em;
			text-transform: uppercase;
			color: var(--accent);
			margin-bottom: 8px;
		}
		h1 {
			margin: 0 0 8px;
			font-size: 22px;
			line-height: 1.25;
		}
		.subtitle {
			margin: 0 0 22px;
			font-size: 14px;
			color: var(--muted);
		}
		.options {
			display: flex;
			flex-direction: column;
			gap: 12px;
			margin-bottom: 20px;
		}
		label.option {
			display: flex;
			gap: 12px;
			align-items: flex-start;
			padding: 14px 16px;
			border: 1.5px solid var(--border);
			border-radius: 10px;
			cursor: pointer;
			transition: border-color 0.15s, background 0.15s;
		}
		label.option:has(input:checked) {
			border-color: var(--accent);
			background: var(--accent-soft);
		}
		label.option input {
			margin-top: 3px;
			accent-color: var(--accent);
			width: 16px;
			height: 16px;
			flex-shrink: 0;
		}
		.option-title {
			font-weight: 600;
			font-size: 15px;
			display: flex;
			align-items: center;
			gap: 8px;
		}
		.badge {
			font-size: 11px;
			font-weight: 600;
			padding: 2px 7px;
			border-radius: 999px;
			background: var(--badge-bg);
			color: var(--muted);
		}
		.option-desc {
			margin: 4px 0 0;
			font-size: 13px;
			color: var(--muted);
		}
		.note {
			font-size: 12.5px;
			color: var(--muted);
			background: var(--badge-bg);
			border-radius: 8px;
			padding: 10px 12px;
			margin-bottom: 22px;
		}
		.actions {
			display: flex;
			gap: 10px;
			justify-content: flex-end;
		}
		button {
			font: inherit;
			font-size: 14px;
			font-weight: 600;
			padding: 10px 18px;
			border-radius: 999px;
			border: none;
			cursor: pointer;
		}
		.btn-secondary {
			background: transparent;
			color: var(--muted);
			border: 1px solid var(--border);
		}
		.btn-secondary:hover {
			background: var(--badge-bg);
		}
		.btn-primary {
			background: var(--accent);
			color: #ffffff;
		}
		.btn-primary:hover {
			background: var(--accent-hover);
		}
	</style>
</head>
<body>
	<main class="card">
		<div class="brand">Fulcrum Wiki · MCP</div>
		<h1>Connect ${safeClient}</h1>
		<p class="subtitle">
			Choose what <strong>${safeClient}</strong> is allowed to do in your Fulcrum Wiki before signing in with Google.
		</p>

		<form method="POST" action="${safeAction}">
			<input type="hidden" name="tx" value="${safeTx}" />

			<div class="options" role="radiogroup" aria-label="Access level">
				<label class="option">
					<input type="radio" name="mode" value="read" checked />
					<div>
						<div class="option-title">
							Read only <span class="badge">Safest</span>
						</div>
						<p class="option-desc">
							Search pages, browse spaces, and read content. Cannot create, edit, move, or archive pages.
						</p>
					</div>
				</label>

				<label class="option">
					<input type="radio" name="mode" value="write" />
					<div>
						<div class="option-title">Read &amp; Write</div>
						<p class="option-desc">
							Everything in Read only, plus create, update, move, and archive pages. Permanent deletion is never allowed.
						</p>
					</div>
				</label>
			</div>

			<div class="note">
				<strong>Privacy &amp; Safety:</strong> Your wiki stays in your Google Drive — this server stores neither your pages nor your Google tokens. Every edit is tracked in Google Drive Version History.
			</div>

			<div class="actions">
				<button type="submit" name="decision" value="cancel" class="btn-secondary">Cancel</button>
				<button type="submit" name="decision" value="approve" class="btn-primary">Continue with Google</button>
			</div>
		</form>
	</main>
</body>
</html>`;
}
