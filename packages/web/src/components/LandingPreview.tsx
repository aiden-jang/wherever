import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { buzz } from "./haptics.js";
import { Icon } from "./Icon.js";
import { play } from "./sound.js";

interface TeaserCard {
  name: string;
  category: string;
  emoji: string;
  image: string;
  price: string;
  rating: string;
  distance: string;
  gradient: string;
}

const CARDS: TeaserCard[] = [
  {
    name: "Late Night Pizza Decisions",
    category: "Pizza",
    emoji: "🍕",
    image: "/teaser-pizza.jpg",
    price: "$",
    rating: "4.4",
    distance: "0.9 mi",
    gradient: "linear-gradient(135deg, var(--color-ember), var(--color-flare))",
  },
  {
    name: "Noodle Situation",
    category: "Ramen",
    emoji: "🍜",
    image: "/teaser-ramen.jpg",
    price: "$$",
    rating: "4.1",
    distance: "1.1 mi",
    gradient: "linear-gradient(135deg, var(--color-grape), var(--color-flare))",
  },
  {
    name: "Probably Fine Tacos",
    category: "Tacos",
    emoji: "🌮",
    image: "/teaser-tacos.jpg",
    price: "$",
    rating: "4.6",
    distance: "0.5 mi",
    gradient: "linear-gradient(135deg, var(--color-flame), var(--color-ember))",
  },
];

export function LandingPreview({ suspended = false }: { suspended?: boolean }) {
  const reduce = useReducedMotion();
  const [frame, setFrame] = useState({ index: 0, direction: -1, manual: false });
  const [interaction, setInteraction] = useState({ hovered: false, focused: false });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function updateInteraction(key: keyof typeof interaction, active: boolean) {
    // A timer can expire before React commits the event and runs effect cleanup.
    if (active) clearTimeout(timer.current);
    setInteraction((current) => ({ ...current, [key]: active }));
  }
  const [visible, setVisible] = useState(() => !document.hidden);
  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  useEffect(() => {
    if (reduce !== false || interaction.hovered || interaction.focused || !visible || suspended) return;
    timer.current = setTimeout(
      () =>
        setFrame((current) => ({
          index: (current.index + 1) % CARDS.length,
          direction: -1,
          manual: false,
        })),
      3000,
    );
    return () => clearTimeout(timer.current);
  }, [reduce, interaction, visible, suspended, frame.index]);
  const card = CARDS[frame.index]!;
  function vote(direction: "left" | "right") {
    buzz(direction === "right" ? 12 : [8, 20]);
    play(direction === "right" ? "like" : "pass");
    setFrame((current) => ({
      index: (current.index + 1) % CARDS.length,
      direction: direction === "right" ? 1 : -1,
      manual: true,
    }));
  }

  return (
    <section
      className="preview-card"
      aria-label="Example restaurant preview"
      onMouseEnter={() => updateInteraction("hovered", true)}
      onMouseLeave={() => updateInteraction("hovered", false)}
      onFocusCapture={() => updateInteraction("focused", true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          updateInteraction("focused", false);
      }}
    >
      <div className="preview-card-viewport" aria-live={frame.manual ? "polite" : "off"} aria-atomic="true">
        <div key={card.name} className="preview-card-content" data-direction={frame.direction}>
          <div className="preview-photo relative" style={{ background: card.gradient }}>
            <span aria-hidden className="absolute inset-0 grid place-items-center text-glyph">
              {card.emoji}
            </span>
            <img
              key={card.image}
              src={card.image}
              alt=""
              fetchPriority={frame.index === 0 ? "high" : undefined}
              width={640}
              height={400}
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
              className="relative h-full w-full object-cover"
            />
            <div className="preview-playback">
              <Icon name="deck" size={16} />
              <span>
                Example {frame.index + 1} of {CARDS.length}
              </span>
            </div>
          </div>
          <div className="preview-card-body">
            <h2 className="preview-title">{card.name}</h2>
            <p className="preview-meta">
              <span>
                <Icon name="star" size={17} />
                {card.rating}
                <span className="sr-only"> stars</span>
              </span>
              <i aria-hidden /> {card.category} <i aria-hidden /> {card.price} <i aria-hidden />{" "}
              {card.distance}
            </p>
          </div>
        </div>
      </div>
      <div className="preview-card-actions">
        <div className="vote-main">
          <button type="button" className="vote-no" onClick={() => vote("left")}>
            <Icon name="x" /> Nope
          </button>
          <button type="button" className="vote-yes" onClick={() => vote("right")}>
            <Icon name="heart" /> Yes, please
          </button>
        </div>
      </div>
    </section>
  );
}
