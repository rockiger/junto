/**
 * Lokale Persistenz für `<details>`-Öffnungszustände im Read-Only-Modus ohne Schreibrechte.
 *
 * Was: Liest und speichert pro Wiki-Seite (`fileId`) den Auf-/Zuklapp-Zustand einzelner
 * `<details>`-Blöcke in `localStorage`.
 * Warum: Nutzer mit Schreibrechten (`canEdit`) speichern Read-Only-Änderungen direkt im
 * Markdown-Dokument (analog zu Checklisten). Leser ohne Schreibrechte können den Zustand
 * trotzdem umschalten und behalten ihre Auswahl beim nächsten Öffnen im selben Browser.
 * Wie: Bildet jeden Block über seinen deterministischen Slot-Schlüssel (`index:title`)
 * auf ein Boolean ab und fängt Storage-Fehler (z. B. Private Mode / Headless) sicher ab.
 */

const STORAGE_PREFIX = "fulcrum:details-state:";

export type CollapsibleLocalStateMap = Record<string, boolean>;

/**
 * Erzeugt einen deterministischen Schlüssel für ein `<details>`-Element auf einer Seite.
 *
 * Was: Kombiniert Position (`index`) und normalisierten Titeltext.
 * Warum: Selbst bei mehreren `<details>`-Blöcken auf derselben Seite bleibt die Zuordnung
 * eindeutig und kollisionsfrei.
 */
export function buildCollapsibleSlotKey(index: number, title: string): string {
	const normalized = title.trim().toLowerCase().slice(0, 80);
	return `${index}:${normalized}`;
}

/**
 * Lädt die gespeicherten `<details>`-Zustände für eine Seite aus `localStorage`.
 *
 * Was: Gibt eine Map `{ [slotKey]: boolean }` zurück (oder `{}` bei fehlenden/defekten Daten).
 * Warum: Ermöglicht das Wiederherstellen der persönlichen Lese-Ansicht beim Seitenaufruf.
 */
export function loadLocalCollapsibleStates(
	fileId: string | undefined,
): CollapsibleLocalStateMap {
	if (!fileId || typeof window === "undefined") return {};
	try {
		const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${fileId}`);
		if (!raw) return {};
		const parsed: unknown = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
			return {};
		}
		const result: CollapsibleLocalStateMap = {};
		for (const [key, value] of Object.entries(parsed)) {
			if (typeof value === "boolean") {
				result[key] = value;
			}
		}
		return result;
	} catch {
		return {};
	}
}

/**
 * Speichert den Auf-/Zuklapp-Zustand eines einzelnen `<details>`-Elements lokal im Browser.
 *
 * Was: Aktualisiert den Eintrag für `slotKey` unter `fulcrum:details-state:<fileId>`.
 * Warum: Hält die Lese-Präferenz von Nutzern ohne Drive-Schreibrechte über Reloads hinweg.
 */
export function saveLocalCollapsibleState(
	fileId: string | undefined,
	slotKey: string,
	isOpen: boolean,
): void {
	if (!fileId || typeof window === "undefined") return;
	try {
		const current = loadLocalCollapsibleStates(fileId);
		current[slotKey] = isOpen;
		window.localStorage.setItem(
			`${STORAGE_PREFIX}${fileId}`,
			JSON.stringify(current),
		);
	} catch {
		// Ignorieren, wenn localStorage im Browser deaktiviert oder voll ist.
	}
}
