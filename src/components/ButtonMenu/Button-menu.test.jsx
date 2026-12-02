import React from "react";
import { afterEach, expect, it } from "bun:test";
import { cleanup, fireEvent, render } from "@testing-library/react";

import MenuIcon from "mdi-react/MenuIcon";

import { ButtonMenu } from "./ButtonMenu";

afterEach(cleanup);

it("Menu opens and closes", () => {
	const dom = render(
		<ButtonMenu
			items={[
				{
					key: 1,
					name: "Menu Item 1",
					handler: () => {},
				},
				{
					key: 2,
					name: "Menu Item 2",
					handler: () => {},
				},
				{
					key: 3,
					name: "Menu Item 3",
					handler: () => {},
				},
			]}
		>
			<MenuIcon />
		</ButtonMenu>,
	);
	const { container, getByText, queryByText } = dom;
	const menuButton = container.querySelector("button");

	expect(queryByText(/Menu Item 1/i)).toBeNull();

	fireEvent.click(menuButton);
	const menuItem = getByText(/Menu Item 1/i);
	expect(menuItem).toBeVisible();

	fireEvent.click(menuItem);
	expect(queryByText(/Menu Item 1/i)).toBeNull();

	fireEvent.click(menuButton);
	expect(getByText(/Menu Item 1/i)).toBeVisible();
});

it("Menu has checkmark", () => {
	const dom = render(
		<ButtonMenu
			items={[
				{
					key: 1,
					name: "Menu Item 1",
					handler: () => {},
				},
				{
					key: 2,
					name: "Menu Item 2",
					handler: () => {},
					active: true,
				},
				{
					key: 3,
					name: "Menu Item 3",
					handler: () => {},
				},
			]}
			selectable={true}
		>
			<MenuIcon />
		</ButtonMenu>,
	);
	const { container, getByRole } = dom;
	const menuButton = container.querySelector("button");
	fireEvent.click(menuButton);
	const menu = getByRole("menu");

	const checkmark = menu.querySelector("svg");
	expect(checkmark).toBeVisible();
});
