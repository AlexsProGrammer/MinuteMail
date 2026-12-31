import { randomInt } from 'crypto';

// Short, everyday words, chosen so that no combination is offensive: no people,
// no body parts, no colours of skin. Three lists of 128 and six digits make
// about 41 bits, so that addresses cannot be guessed.
const words = (text: string) => text.trim().split(/\s+/);

export const ADJECTIVES = words(`
  able agile amber ample apt aqua azure bold brave breezy brief bright brisk broad calm candid
  chief civic clean clear clever cosmic cosy crisp curly daily dapper dear deep deft eager early
  easy epic even exact fair famous fancy fast fine firm first fleet fond frank free fresh
  funny gentle giant glad golden good grand great green handy happy hardy hearty honest humble ideal
  jade jolly jovial just keen kind large late lively local loud loyal lucid lucky lunar magic
  major mellow merry mighty mild minty modern modest neat new nice nimble noble novel odd olive
  open oval patient perky plain plucky polar polite proud quick quiet rapid rare ready regal rich
  royal rustic safe sage scenic serene sharp shiny silent silver simple smart smooth snowy solar solid
`);

export const THINGS = words(`
  acorn anchor apple arch atlas badge bamboo barn basil beacon bell berry birch board boat book
  bottle branch brass bread breeze brick bridge brook brush bucket button cabin cactus camera candle canoe
  canyon carpet castle cedar chair chalk cherry cliff clock cloud clover coast cocoa coin comet copper
  coral cotton crane crate creek crown crystal cup curtain daisy delta desk dune eagle easel echo
  elm ember fabric fern field fig flame flute forest fork garden gate ginger glade glass globe
  grain grape grove harbor harp hazel hedge hill honey horn island ivy jacket jar jasper jungle
  kettle key kite ladder lake lamp lantern leaf lemon lily linen lotus lunch lute mango maple
  marble meadow melon mint mirror moon moss mug nest nickel nutmeg oak oasis ocean orbit orchid
`);

export const ANIMALS = words(`
  albatross alpaca anchovy antelope armadillo auk axolotl badger barbel bat bear bee beetle bison bluejay bobcat
  bonito buffalo bunting camel canary caribou carp cat chamois cheetah chicken chipmunk cicada civet cobra cod
  condor cougar coyote crab cricket curlew deer dingo dodo dog dolphin donkey dove dragon duck egret
  eland elk emu ermine falcon ferret finch firefly fish flamingo fox frog gazelle gecko gerbil gibbon
  giraffe gnu goat goose gopher grouse gull hamster hare hawk hedgehog heron herring hippo horse hornet
  hound ibex ibis iguana impala jackal jaguar jay kestrel kingfisher kiwi koala kudu ladybird lark lemur
  leopard lion lizard llama lobster lynx macaw magpie mallard manatee marlin marmot marten meerkat mink mole
  moose moth mouse mule newt ocelot octopus okapi orca oriole osprey ostrich otter owl panda panther
`);

const pick = (list: string[]) => list[randomInt(list.length)];

/** Such as "quiet-river-fox-482139": easy to read and to dictate. */
export const randomName = () =>
  `${pick(ADJECTIVES)}-${pick(THINGS)}-${pick(ANIMALS)}-${String(randomInt(1_000_000)).padStart(6, '0')}`;
