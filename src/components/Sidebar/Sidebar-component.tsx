// @ts-nocheck


import { isMobileDevice } from "lib/helper"
import AccountMultipleOutlineIcon from "mdi-react/AccountMultipleOutlineIcon"
import ArchiveOutlineIcon from "mdi-react/ArchiveOutlineIcon"
import HomeIcon from "mdi-react/HomeOutlineIcon"
import StarIcon from "mdi-react/StarOutlineIcon"
import { SidebarItem } from "./SidebarItem"
import { SidebarSharedDrives } from "./SidebarSharedDrives"
import { SidebarTree } from "./SidebarTree"

window.isMobileDevice = isMobileDevice

const SidebarRenderer = () => {
	return (
		<>
			<SidebarItem
				icon={HomeIcon}
				name="Home"
				path="/home"
				tooltip="Your home page (g h)"
				className="mt-4"
			/>
			<div>
				<div id="Sidebar-Navigation">
					<SidebarTree />
					<SidebarSharedDrives />
					<SidebarItem
						icon={StarIcon}
						name="Starred"
						path="/starred"
						tooltip="Your starred pages (g s)"
						className="mt-4"
					/>
					<SidebarItem
						icon={AccountMultipleOutlineIcon}
						name="Shared with me"
						path="/shared-with-me"
						tooltip="Pages shared with me (g m)"
					/>
					<SidebarItem
						icon={ArchiveOutlineIcon}
						name="Archive"
						path="/archive"
						tooltip="Archived files and wikis (g a)"
					/>
				</div>
			</div>
		</>
	)
}

export default SidebarRenderer
