import { useNavigate } from "@tanstack/react-router";
import { Breadcrumb, Breadcrumbs } from "react-aria-components/Breadcrumbs";
import _ from "lodash";
import NavigateNextIcon from "mdi-react/NavigateNextIcon";
import FileTreeIcon from "mdi-react/FileTreeIcon";

import { ButtonMenu } from "components/ButtonMenu";
import { getTitleFromFile } from "lib/helper";
import { triggerPageContentPrefetch } from "lib/pageContentStore";

import type { IProps } from "./Breadcrumbs.d";
import { useBreadcrumbs } from "./breadcrumbs-hooks";

/**
 * Breadcrumb component that shows the descendents of the given file
 * @param props
 */
export const BreadcrumbsBar = (props: IProps) => {
	const { children, fileId } = props;
	const { childPages, parentPages } = useBreadcrumbs(fileId);
	const navigate = useNavigate();

	if (parentPages.length === 0) return null;
	return (
		<span
			id="breadcrumbsBar"
			className="relative block min-w-0 flex-1 text-xl font-normal"
		>
			<Breadcrumbs
				aria-label="breadcrumb"
				id="breadcrumbs"
				className="m-0 flex h-10 min-w-0 max-w-full flex-nowrap items-center overflow-hidden list-none p-0"
			>
				{parentPages.map((el) => {
					const title = getTitleFromFile(el.file);
					if (!title) return null;
					return (
						<Breadcrumb
							key={el.file.id}
							className="flex shrink-0 select-none items-center"
						>
							{({ isCurrent }) => (
								<>
									<ButtonMenu
										buttonType="LinkButton"
										onOpenChange={(open) => {
											if (open) {
												triggerPageContentPrefetch(el.file.id);
											}
										}}
										items={_.concat(
											[
												{
													key: el.file.id,
													name: getTitleFromFile(el.file),
													handler: () =>
														void navigate({
															to: "/page/$id",
															params: {
																id: el.file.id,
															},
														}),
												},
											],
											el.children.map((child) => ({
												key: child.id,
												name: getTitleFromFile(child),
												handler: () =>
													void navigate({
														to: "/page/$id",
														params: {
															id: child.id,
														},
													}),
											})),
										)}
										tooltip={title}
									>
										{title}
									</ButtonMenu>
									{!isCurrent && (
										<NavigateNextIcon className="mx-2 flex shrink-0" />
									)}
								</>
							)}
						</Breadcrumb>
					);
				})}
				<Breadcrumb className="flex min-w-0 flex-1 select-none items-center">
					<div className="flex min-w-0 max-w-full items-center">
						<span className="inline-flex min-h-8 min-w-0 max-w-full items-center py-1 [&>div]:flex [&>div]:min-w-0 [&>div]:max-w-full [&>div]:items-center [&_input]:translate-y-0">
							{children}
						</span>
						{!_.isEmpty(childPages) ? (
							<span className="shrink-0">
								<ButtonMenu
									items={childPages.map((child) => ({
										key: child.id,
										name: getTitleFromFile(child),
										handler: () =>
											void navigate({
												to: "/page/$id",
												params: { id: child.id },
											}),
									}))}
								>
									<FileTreeIcon />
								</ButtonMenu>
							</span>
						) : null}
					</div>
				</Breadcrumb>
			</Breadcrumbs>
		</span>
	);
};
