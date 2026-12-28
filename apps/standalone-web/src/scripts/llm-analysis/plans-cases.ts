/**
 * Fictional chats, labelled by hand: did the two agree to meet, or take the
 * chat to another app? One message a line, "u" for the uploader and "m" for the
 * match. "3d" and the like is the time since the message before, else an hour.
 *
 * The question was tuned on TUNING only. HELD_OUT was scored once it was done.
 */
export type PlansCase = { plans: boolean; chat: string };
const yes = (chat: string): PlansCase => ({ plans: true, chat });
const no = (chat: string): PlansCase => ({ plans: false, chat });

export const TUNING: PlansCase[] = [
  yes(`u hey, how was the concert?
m so good! my ears are still ringing
u haha worth it. drinks on friday?
m yes! 8 at the usual place?
u perfect, see you there`),
  yes(`u is that a real owl?
m haha yes, I volunteer at a rescue
u that is amazing
m come see them sometime, I'm on instagram, @owl_lady
u followed you!`),
  yes(`u hi! what are you reading now?
m a book about whales
u whales deserve it. I'm bad at this app, can I text you instead?
m sure, 912 34 567`),
  yes(`u best ramen in town?
m easy, the place by the station
u take me there thursday?
m deal, 7pm?
u 7 it is`),
  yes(`m hei! kult bilde
u takk! er du ofte i marka?
m hver helg nesten
u skal vi ta en tur på søndag?
m ja gjerne! kl 12 ved Sognsvann?
u supert, sees da`),
  yes(`u so tea or coffee person?
m coffee, always
u good answer. here's my number 98765432, easier there
m texted you!`),
  yes(`u how's the new job?
m tiring but fun
u you need a drink then. tomorrow?
m can't tomorrow, wednesday?
u wednesday works, I'll book a table`),
  yes(`u that was a great evening
m it was! I had so much fun
u again next week?
m definitely`),
  yes(`u running 5 min late, sorry!
m no worries, I'm at the bar
u ok I see you`),
  yes(`u hola! de dónde eres?
m de Valencia, y tú?
u Oslo. te paso mi whatsapp?
m sí claro
u 98765432`),
  yes(`u do you climb indoors too?
m only when it rains, so always
u want to try the new gym saturday?
m yes please, morning or afternoon?
u afternoon, 2pm
m see you at 2`),
  yes(`u I barely check this. do you have snap?
m yeah it's lena_93
u added`),
  no(`u hey! how's your week?
m busy, yours?
u same, lots of work
m hang in there`),
  no(`u we should grab a drink sometime
m haha maybe
u you pick the place`),
  no(`u dinner on friday?
m sorry, I just started seeing someone
u no worries, good luck!`),
  no(`u is that Lisbon?
m yes! last summer
u I went in may, loved it
m the food!!
u the pastries alone`),
  no(`u want to meet for coffee this week?
1d u or next week?
4d u guess not :)`),
  no(`u what do you do?
m I'm a nurse, you?
u I build furniture
m wow, that's cool
u thanks, what kind of ward?`),
  no(`u can I get your number?
m let's chat here a bit first
u fair enough. so what's your favourite film?
m anything with a heist`),
  no(`u jeg skal på hytta i helga
m å så deilig! hvor da?
u Trysil
m kos deg!`),
  no(`u I'm seeing friends on saturday at 7, you?
m working all weekend sadly
u ouch, hope it's quiet`),
  no(`u beach or mountains?
m mountains
u correct
m haha was that a test`),
  no(`m I deleted instagram last year, best decision
u I should do that too
m do it!
u maybe after the holidays`),
  no(`u hey
m hey
u how are you
m good and you
u good`),
];

export const HELD_OUT: PlansCase[] = [
  yes(`u your dog looks like a small bear
m he acts like one too
u can I meet the bear?
m haha sure, we walk by the river on sundays at 10
u I'll be there with treats`),
  yes(`u you had me at karaoke
m what's your song?
u total eclipse of the heart
m ok we have to go. tuesday is karaoke night
u I'm in. meet at 9?
m 9 is good`),
  yes(`u this app keeps logging me out
m same, so annoying
u telegram?
m yes, same name there, marta_v
u messaged you`),
  yes(`m so are you taking me out or what
u bold! I like it. monday, the wine bar on the corner
m monday it is`),
  yes(`u sorry for the slow reply, exam week
m no stress, how did it go?
u passed! celebrating friday, join me?
m congrats! yes, what time
u 19:30, I'll send you the address`),
  yes(`u hyggelig å møte deg i går!
m i like måte! ble litt sent haha
u verdt det. kino på torsdag?
m ja!`),
  yes(`u do you want to swap numbers?
m good idea, 40 55 66 77
u got it, I'll write you tonight`),
  yes(`u is the exhibition still on?
m until the 14th I think
u let's go before it closes. saturday at 1?
m can we say 2?
u 2 is great, meet by the entrance`),
  yes(`u where are you?
m by the fountain, blue coat
u found you`),
  yes(`u I make a decent lasagne
m prove it
u ok, my place, sunday?
m bringing wine
u and I'll make dessert too`),
  yes(`m wo wohnst du?
u in Kreuzberg, und du?
m Neukölln, gar nicht weit
u Kaffee am Samstag?
m gern! 15 Uhr?
u passt, bis Samstag`),
  yes(`u my insta is more alive than this, tom.runs
m found you, nice marathon pic
u thanks! talk there`),
  yes(`u still on for tonight?
m yes! leaving work now
u great, I got us a table outside`),
  yes(`u do you play tennis?
m badly
u perfect, so do I. court is booked wednesday at 6 if you want
m ok but no laughing
u no promises, see you wednesday`),
  yes(`u I fly home on the 3rd
m let's do the 5th then?
u the 5th works. same cafe?
m same cafe`),
  yes(`u this is my work phone so I'll be on whatsapp instead
m ok send me your number
u +44 7700 900123
m done`),
  no(`u I'd love to see that band live
m me too, they're touring next year
u they should come here
m fingers crossed`),
  no(`u free this weekend?
m no, family visit
u next weekend?
m not sure yet, I'll let you know
6d u how was the family visit?`),
  no(`u best thing you cooked lately?
m burnt toast
u gourmet
m I know right`),
  no(`u drink tonight?
m you're a bit fast for me haha
u fair! what's your pace?
m a few more messages at least`),
  no(`u wow, you've been to Japan
m twice! going again in april
u jealous, which cities?
m Kyoto and Osaka this time
u have the best trip`),
  no(`u here's my number if you want to talk, 98765432
3d u no pressure!`),
  no(`u what are you up to on friday?
m dinner with my sister
u sounds nice, where?
m the thai place, 7 o'clock
u good choice`),
  no(`u er du ny i byen?
m ja, flyttet hit i august
u hva synes du så langt?
m kaldt! men fint
u bare vent til januar`),
  no(`u can I take you for dinner?
m thanks but I don't think we're a match
u all good, take care`),
  no(`u how long have you been on here?
m two weeks, already tired of it
u same. nobody ever meets up
m haha so true`),
  no(`u we both like chess!
m rusty though
u e4
m c5
u Nf3
m d6`),
  no(`u that hike looks brutal
m 9 hours, never again
u so when is the next one
m haha in may probably
u of course it is`),
  no(`u do you have instagram?
m I don't give it out, sorry
u no problem, respect that
m thanks for understanding`),
  no(`u should we meet?
m would be fun at some point
u yeah for sure
m so what do you do for work?
u teacher, you?
m dentist`),
  no(`u happy birthday!
m thank you!!
u any plans?
m cake and a nap
u the dream`),
  no(`u I booked a table for friday but my friend cancelled
m oh no
u more food for me
m that's the spirit`),
];
