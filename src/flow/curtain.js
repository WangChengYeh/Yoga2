// The dark between the town and a level. It is lifted on the show's own first picture: lifted before, there was a moment of
// her back, or of a net post before her face (issue 894).
const FADE_MS = 250;
/** element: the dark, over the whole stage (null: none, a check). firstPicture(): puts what is to be seen on the screen first. */
export function createCurtain({ element, firstPicture = () => {}, onLift = () => {} }) {
  const wait = () => new Promise(done => setTimeout(done, FADE_MS));
  return {
    async fadeTo(dark) { element?.classList.toggle('dark', dark); await wait(); },
    lift() { firstPicture(); if (element?.classList.contains('dark')) this.fadeTo(false); onLift(); },
    /** Away at once: 娛樂模式 is turned off. */
    open() { element?.classList.remove('dark'); },
  };
}
