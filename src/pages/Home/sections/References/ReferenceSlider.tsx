import { IconButton, Stack } from "@mui/material";
import { useCallback, useEffect, useRef, useState } from "react";
import ReferenceCard, { ReferenceCardType } from "./ReferenceCard";
import ArrowLeftIcon from "@mui/icons-material/ArrowLeft";
import ArrowRightIcon from "@mui/icons-material/ArrowRight";
import SingleReferenceCard from "./SingleReferenceCard";
import { useMobile } from "@/hooks/useMobile";

interface ReferenceSliderProps {
  referenceCards: ReferenceCardType[];
}
const ReferenceSlider = ({ referenceCards }: ReferenceSliderProps) => {
  const isMobile = useMobile();
  const cardWidth = isMobile ? 270 : 720;
  const cardsDesktop = referenceCards.map((reference, index) => (
    <ReferenceCard
      reference={reference}
      index={index}
      cardWidth={cardWidth - 20}
    />
  ));
  const cardsMobile: JSX.Element[] = [];
  referenceCards.forEach((reference) => {
    cardsMobile.push(<SingleReferenceCard reference={reference} />);
    cardsMobile.push(<SingleReferenceCard details reference={reference} />);
  });
  const cards = isMobile ? cardsMobile : cardsDesktop;
  const length = cards.length;
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const nextCardIndex =
    currentCardIndex < cards.length - 1 ? currentCardIndex + 1 : 0;
  const prevCardIndex =
    currentCardIndex > 0 ? currentCardIndex - 1 : cards.length - 1;

  const currentCards = [
    cards[prevCardIndex],
    cards[currentCardIndex],
    cards[nextCardIndex],
  ];
  const [direction, setDirection] = useState(0);
  const timeout = useRef<number | null>(null);
  const buttonsDisabled = length < 2 || direction !== 0;
  const position = -(1 + direction) * cardWidth;
  const transition = direction === 0 ? "none" : "left 0.3s ease-in-out";

  const changeCard = useCallback((step: 1 | -1) => {
    if (length < 2 || timeout.current !== null) return;
    setDirection(step);
    timeout.current = window.setTimeout(() => {
      setDirection(0);
      setCurrentCardIndex((index) => (index + step + length) % length);
      timeout.current = null;
    }, 300);
  }, [length]);

  useEffect(() => {
    setCurrentCardIndex(0);
    setDirection(0);
    if (length < 2) return;

    const interval = window.setInterval(() => changeCard(1), 5000);
    return () => {
      window.clearInterval(interval);
      if (timeout.current !== null) window.clearTimeout(timeout.current);
      timeout.current = null;
    };
  }, [cardWidth, length, changeCard]);

  if (!length) return null;

  return (
    <Stack justifyContent="center" alignItems="center" flexDirection="row">
      <IconButton
        aria-label="left"
        disabled={buttonsDisabled}
        onClick={() => changeCard(-1)}
        color="primary"
      >
        <ArrowLeftIcon />
      </IconButton>
      <Stack
        width={cardWidth}
        height={480}
        flexDirection="row"
        sx={{ position: "relative", overflow: "hidden" }}
      >
        <Stack
          width={3 * cardWidth}
          height={480}
          flexDirection="row"
          sx={{
            display: "grid",
            gridTemplateColumns: "2fr 4fr 4fr 4fr 2fr",
            position: "absolute",
            left: `${position}px`,
            transition: `${transition}`,
          }}
        >
          {currentCards.map((card, index) => (
            <div key={index}>{card}</div>
          ))}
        </Stack>
      </Stack>
      <IconButton
        aria-label="right"
        disabled={buttonsDisabled}
        onClick={() => changeCard(1)}
        color="primary"
      >
        <ArrowRightIcon />
      </IconButton>
    </Stack>
  );
};
export default ReferenceSlider;
