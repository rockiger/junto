/**
 * Grenzt die Vorschläge im Verlinkungsdialog auf die Eingabe im Link-Feld ein.
 * Eine leere Eingabe lässt die Liste unverändert, damit man ohne Tippen
 * alle Seiten sieht. Name und Href zählen beide, weil man entweder sucht
 * oder einen Teil der Adresse einfügt.
 */
export function filterLinkItems<T extends { href: string; name: string }>(
	items: T[],
	query: string,
	matches: (text: string, query: string) => boolean = (text, needle) =>
		text.toLowerCase().includes(needle.toLowerCase()),
): T[] {
	const needle = query.trim();
	if (!needle) return items;
	return items.filter(
		(item) => matches(item.name, needle) || matches(item.href, needle),
	);
}
