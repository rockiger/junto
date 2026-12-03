export function GlobalShortcuts() {
	return (
		<>
			<h1>Global Shortcuts</h1>
			<div className="overflow-x-auto">
				<table>
				<thead>
					<tr>
						<th>Feature</th>
						<th>Shortcut</th>
					</tr>
				</thead>
				<tbody>
					<tr>
						<td>Create a new page</td>
						<td>c</td>
					</tr>
					<tr>
						<td>Edit the current page</td>
						<td>e</td>
					</tr>
					<tr>
						<td>Star or unstar the current page</td>
						<td>f</td>
					</tr>
					<tr>
						<td>Rename the current page</td>
						<td>r</td>
					</tr>
					<tr>
						<td>Open search</td>
						<td>
							/ or Ctrl+P / ⌘+P. Outside the editor, Ctrl+K / ⌘+K also opens
							search.
						</td>
					</tr>
					<tr>
						<td>Show help</td>
						<td>? or Ctrl+/ / ⌘+/</td>
					</tr>
					<tr>
						<td>Go to Home</td>
						<td>g then h</td>
					</tr>
					<tr>
						<td>Go to Starred</td>
						<td>g then s</td>
					</tr>
					<tr>
						<td>Go to Archive</td>
						<td>g then a</td>
					</tr>
					<tr>
						<td>Go to Shared with me</td>
						<td>g then m</td>
					</tr>
				</tbody>
			</table>
			</div>
			<p>
				On a German keyboard Ctrl+/ is the same keys as Ctrl+Shift+7. While
				editing, that chord inserts a numbered list. Elsewhere it opens help.
			</p>
			<p>
				g then a opens the Archive page. It does not archive the current page.
			</p>
		</>
	);
}
