/**
 * Questions that are never picked, because few players know the thing at all. Their files stay, so days that
 * already had them still work. Take a line out to bring its questions back.
 */
export const RESTING = new Set(
  [
    "aardwolf binturong bush-dog colobus dhole gerenuk greater-kudu jaguarundi kinkajou sable-antelope snub-nosed-monkeys two-toed-sloths",
    "butterworts cattleya cinchona desert-rose gum-arabic marula mistletoe-cactus nipa-palm panama-hat-plant peruvian-lilies puya staghorn-ferns",
    "barite bromine diatomite gallium indium perlite rhenium selenium strontium tellurium vermiculite wollastonite",
    "aetosaurs archaeopteris bothriolepis calamites coryphodon desmostylus glossopteris moeritherium pareiasaurs placodus rhynchosaurs sigillaria",
    "black-wattle common-waxbill giant-salvinia golden-mussel leiothrix mile-a-minute mudsnail pallas-squirrel parrots-feather pumpkinseed strawberry-guava sydney-acacia",
  ].flatMap((line) => line.split(" ")),
);
