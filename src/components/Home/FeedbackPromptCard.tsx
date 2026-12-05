import clsx from "clsx";
import { Button } from "components/gsuite-components/button";
import { IconButtonTrigger } from "components/gsuite-components/icon-button";
import { Event } from "components/Tracking";
import {
	completeFeedbackPrompt,
	dismissFeedbackPrompt,
	FEEDBACK_PROMPT_CHANGE_EVENT,
	recordActiveDay,
	shouldShowFeedbackPrompt,
	snoozeFeedbackPrompt,
} from "lib/feedbackPrompt";
import CloseIcon from "mdi-react/CloseIcon";
import { useEffect, useRef, useState } from "react";

const MARKETPLACE_REVIEW_URL =
	"https://workspace.google.com/marketplace/app/fulcrum_wiki/464179900942";
const FEEDBACK_EMAIL_HREF =
	"mailto:rockiger@gmail.com?subject=Fulcrum%20Wiki%20Feedback";
const FEEDBACK_FORM_URL =
	"https://docs.google.com/forms/d/e/1FAIpQLSegjllDihzlzhT88DgPjWemFQOWcoKb0acroD8NN1li31GuOA/viewform?usp=sf_link";

type PromptStep = "ask" | "positive" | "improve";

export interface FeedbackPromptCardProps {
	className?: string;
}

/**
 * Subtle `/home` dashboard card that asks active users for feedback or a
 * Marketplace review.
 *
 * What: Records today's dashboard visit, shows a three-state feedback prompt
 * (`ask`, `positive`, `improve`) only when eligibility thresholds are met, and
 * reports `"Feedback"` GA4 events.
 * Why: Collects product feedback and Google Workspace Marketplace ratings from
 * genuinely active users without interrupting onboarding or the page editor.
 * How: Evaluates localStorage eligibility via `lib/feedbackPrompt`, listens for
 * dev helper state updates, guards `"Feedback" / "Shown"` with a ref against
 * StrictMode double-firing, and uses Fulcrum's existing button primitives.
 */
export function FeedbackPromptCard({ className }: FeedbackPromptCardProps) {
	const [isVisible, setIsVisible] = useState(false);
	const [step, setStep] = useState<PromptStep>("ask");
	const hasTrackedShownRef = useRef(false);

	useEffect(() => {
		recordActiveDay();
		setIsVisible(shouldShowFeedbackPrompt());

		const handleStateChange = () => {
			const nextVisible = shouldShowFeedbackPrompt();
			setIsVisible(nextVisible);
			if (nextVisible) {
				setStep("ask");
			}
		};

		window.addEventListener(FEEDBACK_PROMPT_CHANGE_EVENT, handleStateChange);
		return () => {
			window.removeEventListener(
				FEEDBACK_PROMPT_CHANGE_EVENT,
				handleStateChange,
			);
		};
	}, []);

	useEffect(() => {
		if (isVisible && !hasTrackedShownRef.current) {
			hasTrackedShownRef.current = true;
			Event("Feedback", "Shown");
		} else if (!isVisible) {
			hasTrackedShownRef.current = false;
		}
	}, [isVisible]);

	if (!isVisible) {
		return null;
	}

	const handlePositive = () => {
		Event("Feedback", "Positive");
		setStep("positive");
	};

	const handleImprove = () => {
		Event("Feedback", "Improve");
		setStep("improve");
	};

	const handleSnooze = () => {
		Event("Feedback", "Snoozed");
		snoozeFeedbackPrompt();
		setIsVisible(false);
	};

	const handleDismiss = () => {
		Event("Feedback", "Dismissed");
		dismissFeedbackPrompt();
		setIsVisible(false);
	};

	const handleMarketplaceClick = () => {
		Event("Feedback", "Marketplace Clicked");
		window.open(MARKETPLACE_REVIEW_URL, "_blank", "noopener,noreferrer");
		completeFeedbackPrompt();
		setIsVisible(false);
	};

	const handleEmailClick = () => {
		Event("Feedback", "Email Clicked");
		completeFeedbackPrompt();
		setIsVisible(false);
	};

	const handleFormClick = () => {
		Event("Feedback", "Form Clicked");
		window.open(FEEDBACK_FORM_URL, "_blank", "noopener,noreferrer");
		completeFeedbackPrompt();
		setIsVisible(false);
	};

	return (
		<aside
			aria-label="Fulcrum Wiki feedback"
			className={clsx(
				"rounded-panel border border-edge bg-surface-paper px-4 py-3.5 text-fg-default",
				className,
			)}
		>
			<div className="flex items-start justify-between gap-2">
				<div className="flex min-w-0 flex-1 flex-col gap-3 md:flex-row md:items-center md:justify-between md:gap-4">
					{step === "ask" && (
						<>
							<div className="min-w-0">
								<p className="text-sm font-medium text-heading">
									Finding Fulcrum Wiki useful?
								</p>
								<p className="mt-0.5 text-sm text-fg-muted">
									Your feedback helps decide what gets built next.
								</p>
							</div>
							<div className="flex shrink-0 flex-wrap items-center gap-2">
								<Button variant="primary" onPress={handlePositive}>
									Yes, it helps
								</Button>
								<Button variant="secondary" onPress={handleImprove}>
									Could be better
								</Button>
								<Button variant="quiet" onPress={handleSnooze}>
									Not now
								</Button>
							</div>
						</>
					)}

					{step === "positive" && (
						<>
							<p className="min-w-0 text-sm text-fg-default">
								Glad to hear that. A short rating on the Google Workspace
								Marketplace helps other Google Drive users find Fulcrum.
							</p>
							<div className="flex shrink-0 flex-wrap items-center gap-2">
								<Button variant="primary" onPress={handleMarketplaceClick}>
									Rate on Marketplace
								</Button>
								<Button variant="quiet" onPress={handleSnooze}>
									Maybe later
								</Button>
							</div>
						</>
					)}

					{step === "improve" && (
						<>
							<p className="min-w-0 text-sm text-fg-default">
								Sorry something got in your way. Send a quick note so I can look
								into it.
							</p>
							<div className="flex shrink-0 flex-wrap items-center gap-2">
								<a
									href={FEEDBACK_EMAIL_HREF}
									onClick={handleEmailClick}
									className="inline-flex min-h-10 items-center justify-center rounded-full bg-icon-blue px-4 font-sans text-sm font-medium text-on-accent no-underline outline-none transition-[color,background,transform] duration-200 hover:bg-accent-dark focus-visible:shadow-focus active:scale-[0.98]"
								>
									Send email
								</a>
								<Button variant="secondary" onPress={handleFormClick}>
									Open feedback form
								</Button>
								<Button variant="quiet" onPress={handleDismiss}>
									Dismiss
								</Button>
							</div>
						</>
					)}
				</div>

				<IconButtonTrigger
					ariaLabel="Don't show again"
					onPress={handleDismiss}
					className="-mr-2 -mt-1.5 shrink-0"
				>
					<CloseIcon className="h-4 w-4" />
				</IconButtonTrigger>
			</div>
		</aside>
	);
}

export default FeedbackPromptCard;
