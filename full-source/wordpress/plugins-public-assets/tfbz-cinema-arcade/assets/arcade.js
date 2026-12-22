/* TFIBuzzZone Cinema Arcade v1.0. Original questions; no external API, cookies or user account. */
(function () {
  'use strict';
  // q, correct, three plausible alternatives, explanation, coverage.
  const sprint = [
    ['Who directed RRR (2022)?','S. S. Rajamouli','Sukumar','Puri Jagannadh','Prashanth Neel','RRR was directed by S. S. Rajamouli and follows fictionalized versions of two Indian revolutionaries.','telugu'],
    ['Which actor plays Pushpa Raj in Pushpa: The Rise?','Allu Arjun','Ram Charan','Prabhas','Nani','Allu Arjun plays the red-sandalwood smuggler Pushpa Raj.','telugu'],
    ['Which film tells a revenge story involving a reincarnated housefly?','Eega','Magadheera','Rangasthalam','Jersey','Eega (2012) turns a tiny housefly into an unlikely action hero.','telugu'],
    ['Who directed the two Baahubali films?','S. S. Rajamouli','Nag Ashwin','Koratala Siva','Trivikram Srinivas','The Baahubali films were directed by S. S. Rajamouli.','telugu'],
    ['Which film dramatizes the life of actress Savitri?','Mahanati','Sita Ramam','Jersey','Geetha Govindam','Mahanati is a biographical drama about legendary Indian actress Savitri.','telugu'],
    ['Who played the lead role in Sita Ramam?','Dulquer Salmaan','Nani','Vijay Deverakonda','Ram Pothineni','Dulquer Salmaan stars as Lieutenant Ram in Sita Ramam.','telugu'],
    ['Which Telugu film features the song “Naatu Naatu”?','RRR','Baahubali 2','Pushpa','Magadheera','The energetic song Naatu Naatu appears in RRR and won an Academy Award for Original Song.','telugu'],
    ['Who played Amarendra Baahubali?','Prabhas','Mahesh Babu','N. T. Rama Rao Jr.','Allu Arjun','Prabhas plays both Amarendra Baahubali and Mahendra Baahubali in the saga.','telugu'],
    ['Which actor stars as Chitti Babu in Rangasthalam?','Ram Charan','Nani','Ravi Teja','Varun Tej','Ram Charan plays Chitti Babu in Sukumar’s Rangasthalam.','telugu'],
    ['Who played the central role in Jersey (2019)?','Nani','Dulquer Salmaan','Adivi Sesh','Naga Chaitanya','Nani plays Arjun, a cricketer making a comeback, in the 2019 Telugu film Jersey.','telugu'],
    ['Who directed Aakasamlo Oka Tara (2026)?','Pavan Sadineni','Nag Ashwin','Hanu Raghavapudi','Srikanth Odela','Pavan Sadineni directed the Telugu film Aakasamlo Oka Tara.','telugu'],
    ['Which actor headlines the film Salaar: Part 1 – Ceasefire?','Prabhas','Yash','Ram Charan','Vijay Deverakonda','Prabhas plays Deva in Salaar: Part 1 – Ceasefire.','telugu'],
    ['Who directed Magadheera (2009)?','S. S. Rajamouli','Sukumar','Boyapati Srinu','Gautham Vasudev Menon','Magadheera is an epic romantic action film directed by S. S. Rajamouli.','telugu'],
    ['Which film has a futuristic setting in the year 2898 AD?','Kalki 2898 AD','Aditya 369','Eega','Agent Sai Srinivasa Athreya','Kalki 2898 AD blends science fiction with ideas from Indian mythology.','telugu'],
    ['Who stars as Bantu in Ala Vaikunthapurramuloo?','Allu Arjun','Nani','Ram Charan','Naga Chaitanya','Allu Arjun portrays Bantu in Ala Vaikunthapurramuloo.','telugu'],
    ['Who plays Arjun in the original Telugu film Arjun Reddy?','Vijay Deverakonda','Shahid Kapoor','Adivi Sesh','Nithiin','Vijay Deverakonda stars in the Telugu-language original Arjun Reddy (2017).','telugu'],
    ['Which movie features the character Komaram Bheem?','RRR','Jersey','Pushpa','Salaar','N. T. Rama Rao Jr. portrays a fictionalized version of Komaram Bheem in RRR.','telugu'],
    ['Which film starred Ram Charan as Kala Bhairava in a past-life story?','Magadheera','Rangasthalam','Dhruva','Bruce Lee: The Fighter','Magadheera combines reincarnation, romance and action across two eras.','telugu'],
    ['Who directed Titanic (1997)?','James Cameron','Steven Spielberg','Christopher Nolan','Peter Jackson','James Cameron directed the blockbuster romance-disaster film Titanic.','world'],
    ['On which moon does the main story of Avatar take place?','Pandora','Europa','Titan','Arrakis','Avatar takes place largely on Pandora, a fictional habitable moon.','world'],
    ['Who directed Inception (2010)?','Christopher Nolan','Denis Villeneuve','David Fincher','James Cameron','Christopher Nolan wrote and directed Inception, a thriller built around shared dreaming.','world'],
    ['Which animated film introduced Woody and Buzz Lightyear?','Toy Story','Cars','Shrek','The Incredibles','Pixar’s Toy Story introduced the toy characters Woody and Buzz Lightyear.','world'],
    ['What is the central sport in Dangal?','Wrestling','Cricket','Football','Boxing','Dangal follows the wrestling journeys of the Phogat sisters.','world'],
    ['Which film centers on the friendship of Jai and Veeru?','Sholay','Lagaan','Don','Zanjeer','Sholay is the iconic Hindi-language action-adventure featuring Jai and Veeru.','world'],
    ['Which creature is the major threat in Jaws (1975)?','A shark','A dinosaur','A giant squid','A crocodile','Steven Spielberg’s Jaws made the great white shark a cinematic menace.','world'],
    ['Which movie includes a famous cricket match against British officers?','Lagaan','Dangal','Chak De! India','83','Lagaan uses a cricket match as a decisive challenge in colonial India.','world'],
    ['Who is the main hero of The Matrix?','Neo','Jack Dawson','Tony Stark','Paul Atreides','Keanu Reeves plays Neo in The Matrix.','world'],
    ['What is the name of the lion cub in The Lion King?','Simba','Mufasa','Scar','Zazu','Simba is the young lion at the heart of The Lion King.','world'],
    ['Which filmmaker directed Jurassic Park (1993)?','Steven Spielberg','George Lucas','Tim Burton','James Cameron','Steven Spielberg brought Jurassic Park to cinemas in 1993.','world'],
    ['Which film explores travel through a wormhole to distant worlds?','Interstellar','The Martian','Gravity','Arrival','Interstellar explores a mission through a wormhole as Earth faces an ecological crisis.','world'],
    ['Which Hindi film follows three engineering college friends?','3 Idiots','Chhichhore','Student of the Year','Taare Zameen Par','3 Idiots follows three engineering students and challenges assumptions about education.','world'],
    ['Who plays Rocky in KGF: Chapter 1?','Yash','Prabhas','Dulquer Salmaan','Vikram','Yash plays Rocky in the Kannada-language KGF series.','world'],
    ['Which film tells the story of rapper Murad?','Gully Boy','Rockstar','Rock On!!','Tamasha','Ranveer Singh portrays aspiring rapper Murad in Gully Boy.','world'],
    ['Who directed the Ponniyin Selvan films?','Mani Ratnam','Shankar','Lokesh Kanagaraj','A. R. Murugadoss','Mani Ratnam directed the two-part adaptation of Kalki’s historical novel.','world'],
    ['Which film is set on the desert planet Arrakis?','Dune','Avatar','Interstellar','Blade Runner 2049','Arrakis is the desert planet at the center of Dune.','world'],
    ['Which animated film features a chef-loving rat named Remy?','Ratatouille','Finding Nemo','Up','Inside Out','Ratatouille follows Remy, a rat with extraordinary culinary ambitions.','world'],
    ['Which actor plays the lead role in Jawan (2023)?','Shah Rukh Khan','Aamir Khan','Ranbir Kapoor','Ajay Devgn','Shah Rukh Khan plays the central dual roles in Jawan.','world']
  ];
  // emojis, question clue, correct answer, three alternatives, explanation, coverage.
  const emoji = [
    ['🔥🌊🤝🐎','Two revolutionaries, fire and water. Name the movie.','RRR','Magadheera','Baahubali','Salaar','RRR brings together fictionalized freedom fighters in an action epic.','telugu'],
    ['🪰❤️⚔️🔄','A tiny hero returns for revenge.','Eega','Jersey','Pushpa','Arjun Reddy','A housefly becomes the avenger in Eega.','telugu'],
    ['👑🏰⚔️🐘','An ancient kingdom, rival heirs and an epic battle.','Baahubali','Magadheera','Salaar','Rangasthalam','Baahubali is built around the fictional kingdom of Mahishmati.','telugu'],
    ['🌲🪓🚛🧔','Red-sandalwood forests and a fearless smuggler.','Pushpa: The Rise','Rangasthalam','Salaar','Jersey','Pushpa: The Rise follows Pushpa Raj in the red-sandalwood trade.','telugu'],
    ['🏏👕🥹🏟️','A cricketer gets one more chance.','Jersey','Magadheera','Eega','Kalki 2898 AD','Jersey tells a heartfelt story of a father and his dream of returning to cricket.','telugu'],
    ['💌🪖❤️❄️','Letters, a soldier and a love story.','Sita Ramam','Mahanati','Jersey','Aakasamlo Oka Tara','Letters form the emotional heart of Sita Ramam.','telugu'],
    ['🎬🌟👩📜','The life story of an iconic actress.','Mahanati','Jersey','Arjun Reddy','Pushpa: The Rise','Mahanati celebrates the film career of Savitri.','telugu'],
    ['🗡️⏳❤️🐎','A warrior, reincarnation and love across centuries.','Magadheera','Baahubali','RRR','Eega','Magadheera uses a past-life connection as its central story device.','telugu'],
    ['🪐⏳🤖🙏','Far-future science fiction with mythological themes.','Kalki 2898 AD','Aditya 369','Salaar','Jersey','Kalki 2898 AD mixes futuristic science fiction with Indian mythology.','telugu'],
    ['⛏️👑💥🏔️','A mining empire and a rebel named Deva.','Salaar','KGF: Chapter 1','Pushpa: The Rise','Rangasthalam','Salaar: Part 1 – Ceasefire centers on the troubled kingdom of Khansaar and Deva.','telugu'],
    ['🚀⭐👧🎓','A girl dreams of reaching for the stars.','Aakasamlo Oka Tara','Sita Ramam','Mahanati','Jersey','Aakasamlo Oka Tara follows an ambitious young girl and support for her dreams.','telugu'],
    ['🏡🎧🌾👨','A village, a hearing impairment and a fight for justice.','Rangasthalam','Arjun Reddy','Jersey','Magadheera','Chitti Babu, played by Ram Charan, lives in the fictional village of Rangasthalam.','telugu'],
    ['🩺💔🔥🎸','A turbulent romance with a medical student protagonist.','Arjun Reddy','Jersey','Sita Ramam','Mahanati','Arjun Reddy follows a surgeon struggling with heartbreak and destructive behavior.','telugu'],
    ['🦸‍♂️🐒🚀💪','A superhero discovers powers linked to Hanuman.','Hanu-Man','Kalki 2898 AD','Eega','Baahubali','The Telugu superhero film Hanu-Man follows Hanumanthu after gaining extraordinary powers.','telugu'],
    ['🚢🧊💔💎','An ocean liner, an iceberg and a doomed romance.','Titanic','The Poseidon Adventure','Life of Pi','The Notebook','Titanic combines romance with the historical ocean-liner disaster.','world'],
    ['🦖🏝️🚙🥚','Dinosaurs roam a famous theme park.','Jurassic Park','King Kong','Jumanji','Avatar','Jurassic Park imagines cloning dinosaurs for a theme park.','world'],
    ['🚀🪐⏳🌽','A space mission, time dilation and a father’s promise.','Interstellar','Gravity','The Martian','Arrival','Interstellar uses relativity and time dilation in a father-daughter story.','world'],
    ['🕶️💊💻🐇','A red pill reveals a simulated reality.','The Matrix','Inception','Tron','Blade Runner','The Matrix asks what reality looks like outside a computer simulation.','world'],
    ['💤🧠🌀🕴️','A team enters layered dreams.','Inception','Interstellar','Shutter Island','Tenet','Inception is built around extracting and planting ideas within dreams.','world'],
    ['🦁👑🌅🐗','A young lion grows into a king.','The Lion King','Madagascar','Zootopia','The Jungle Book','Simba is the young prince at the center of The Lion King.','world'],
    ['🤖🚀🔵🌳','Humans visit a lush world of blue inhabitants.','Avatar','Interstellar','E.T. the Extra-Terrestrial','Dune','Avatar takes place on Pandora and features the Na’vi people.','world'],
    ['🧑‍🎓🧑‍🎓🧑‍🎓🎓','Three engineering friends test the rules.','3 Idiots','Chhichhore','Student of the Year','Wake Up Sid','3 Idiots follows Rancho, Farhan and Raju through engineering college.','world'],
    ['🏏🌧️🇮🇳💰','A village wagers its taxes on a cricket match.','Lagaan','83','Dangal','Chak De! India','Lagaan tells a story about colonial tax and a high-stakes cricket match.','world'],
    ['🐼🥋🥟🐉','An unlikely martial-arts hero loves dumplings.','Kung Fu Panda','Shrek','How to Train Your Dragon','Ratatouille','Po is the unlikely Dragon Warrior in Kung Fu Panda.','world'],
    ['🐠🔎🌊🐢','A father searches the ocean for his son.','Finding Nemo','Luca','The Little Mermaid','Moana','Marlin travels across the ocean in search of Nemo.','world'],
    ['🏡🎈☁️👴','A house travels by balloons.','Up','Inside Out','Coco','Soul','In Up, Carl Fredricksen sends his home soaring with balloons.','world'],
    ['🕷️🕸️🗽🦸','A neighborhood hero with spider powers.','Spider-Man','Batman Begins','Ant-Man','The Flash','Spider-Man is Marvel’s web-slinging superhero.','world'],
    ['🦇🌃🃏💥','A masked Gotham hero faces a clown villain.','The Dark Knight','Joker','The Batman','Batman Forever','The Dark Knight pits Batman against the Joker in Gotham City.','world'],
    ['👽🚲🌕👦','A child helps a stranded alien go home.','E.T. the Extra-Terrestrial','Arrival','Alien','District 9','E.T. features an unforgettable bicycle flight silhouetted against the moon.','world'],
    ['🏜️🪱👑🪐','Giant sandworms and a desert planet.','Dune','Star Wars: A New Hope','Avatar','Mad Max: Fury Road','The giant sandworms live in the deserts of Arrakis in Dune.','world'],
    ['🍫🎟️🏭🎩','A magical chocolate factory tour.','Charlie and the Chocolate Factory','Wonka','The BFG','Paddington','Charlie and the Chocolate Factory follows a child on a remarkable factory visit.','world'],
    ['❄️🏰👭⛄','Two royal sisters and a snowman.','Frozen','Brave','Tangled','Encanto','Frozen follows sisters Anna and Elsa in the kingdom of Arendelle.','world'],
    ['🏴‍☠️⛵🧭💀','Pirates, cursed treasure and the open sea.','Pirates of the Caribbean','Master and Commander','The Goonies','Moana','Pirates of the Caribbean follows adventures involving Captain Jack Sparrow.','world'],
    ['🎹⭐🎬💃','A musician and an actor chase dreams in Los Angeles.','La La Land','A Star Is Born','Whiplash','Moulin Rouge!','La La Land follows two artists trying to make it in Los Angeles.','world']
  ];
  const director = [
    ['Who composed the original score and songs for RRR?','M. M. Keeravani','Devi Sri Prasad','A. R. Rahman','S. Thaman','M. M. Keeravani composed the music for RRR, including Naatu Naatu.','telugu'],
    ['Who directed Pushpa: The Rise?','Sukumar','Trivikram Srinivas','S. S. Rajamouli','Vamshi Paidipally','Sukumar wrote and directed Pushpa: The Rise.','telugu'],
    ['Who directed the Telugu film Jersey (2019)?','Gowtam Tinnanuri','Hanu Raghavapudi','Nag Ashwin','Koratala Siva','Gowtam Tinnanuri directed the 2019 Telugu sports drama Jersey.','telugu'],
    ['Who directed Mahanati (2018)?','Nag Ashwin','S. S. Rajamouli','Sukumar','Sekhar Kammula','Nag Ashwin directed the acclaimed Savitri biographical drama Mahanati.','telugu'],
    ['Who directed Sita Ramam (2022)?','Hanu Raghavapudi','Gowtam Tinnanuri','Pavan Sadineni','Trivikram Srinivas','Sita Ramam is a romantic drama written and directed by Hanu Raghavapudi.','telugu'],
    ['Who directed Kalki 2898 AD (2024)?','Nag Ashwin','Prashanth Neel','Sandeep Reddy Vanga','Sukumar','Nag Ashwin directed the science-fiction epic Kalki 2898 AD.','telugu'],
    ['Who directed Rangasthalam (2018)?','Sukumar','Koratala Siva','Boyapati Srinu','Krish Jagarlamudi','Sukumar directed Rangasthalam, starring Ram Charan and Samantha Ruth Prabhu.','telugu'],
    ['Who directed Arjun Reddy (2017)?','Sandeep Reddy Vanga','Sukumar','Nag Ashwin','Puri Jagannadh','Arjun Reddy marked Sandeep Reddy Vanga’s feature directorial debut.','telugu'],
    ['Who composed the music for Aakasamlo Oka Tara?','G. V. Prakash Kumar','M. M. Keeravani','Devi Sri Prasad','A. R. Rahman','G. V. Prakash Kumar is credited as the film’s music director.','telugu'],
    ['Which cinematographer worked on the Baahubali films?','K. K. Senthil Kumar','Ravi Varman','P. C. Sreeram','Santosh Sivan','K. K. Senthil Kumar served as cinematographer for the Baahubali films.','telugu'],
    ['Who directed Ala Vaikunthapurramuloo?','Trivikram Srinivas','Sukumar','Sandeep Reddy Vanga','Hanu Raghavapudi','Trivikram Srinivas directed Ala Vaikunthapurramuloo.','telugu'],
    ['Who directed Salaar: Part 1 – Ceasefire?','Prashanth Neel','Sukumar','S. S. Rajamouli','Nag Ashwin','Prashanth Neel directed Salaar, following his work on the KGF films.','telugu'],
    ['Who directed Hanu-Man (2024)?','Prasanth Varma','Prashanth Neel','Sukumar','Nag Ashwin','Prasanth Varma directed the Telugu superhero film Hanu-Man.','telugu'],
    ['Who composed the songs for Pushpa: The Rise?','Devi Sri Prasad','Anirudh Ravichander','G. V. Prakash Kumar','M. M. Keeravani','Devi Sri Prasad composed the musical soundtrack for Pushpa: The Rise.','telugu'],
    ['Who wrote and directed Eega (2012)?','S. S. Rajamouli','Sukumar','Pavan Sadineni','Nag Ashwin','S. S. Rajamouli directed Eega, a fantasy revenge film.','telugu'],
    ['Who directed Interstellar (2014)?','Christopher Nolan','Denis Villeneuve','Alfonso Cuarón','Ridley Scott','Christopher Nolan directed Interstellar, with music by Hans Zimmer.','world'],
    ['Who directed Dune (2021)?','Denis Villeneuve','Christopher Nolan','James Cameron','Peter Jackson','Denis Villeneuve directed the 2021 adaptation of Dune.','world'],
    ['Who directed the Korean film Parasite (2019)?','Bong Joon-ho','Park Chan-wook','Hirokazu Kore-eda','Lee Chang-dong','Bong Joon-ho directed Parasite, which won the Academy Award for Best Picture.','world'],
    ['Who composed the score for Interstellar?','Hans Zimmer','John Williams','Ludwig Göransson','Michael Giacchino','Hans Zimmer composed Interstellar’s score, including its famous organ sound.','world'],
    ['Who directed The Grand Budapest Hotel?','Wes Anderson','Martin Scorsese','David Fincher','Greta Gerwig','The Grand Budapest Hotel is a 2014 film directed by Wes Anderson.','world'],
    ['Who directed Oppenheimer (2023)?','Christopher Nolan','David Fincher','Steven Spielberg','James Cameron','Christopher Nolan wrote and directed Oppenheimer.','world'],
    ['Who directed KGF: Chapter 1 (2018)?','Prashanth Neel','Rishab Shetty','Rakshit Shetty','Upendra','Prashanth Neel directed the Kannada-language blockbuster KGF: Chapter 1.','world'],
    ['Who directed the Kannada film Kantara (2022)?','Rishab Shetty','Prashanth Neel','Rakshit Shetty','Pawan Kumar','Rishab Shetty wrote, directed and starred in Kantara.','world'],
    ['Who directed Vikram (2022), starring Kamal Haasan?','Lokesh Kanagaraj','Nelson Dilipkumar','Mani Ratnam','Shankar','Lokesh Kanagaraj directed the Tamil action film Vikram.','world'],
    ['Who directed Jailer (2023), starring Rajinikanth?','Nelson Dilipkumar','Lokesh Kanagaraj','Mani Ratnam','Atlee','Nelson Dilipkumar directed Jailer.','world'],
    ['Who directed the Malayalam film Drishyam (2013)?','Jeethu Joseph','Priyadarshan','Lijo Jose Pellissery','Sibi Malayil','Jeethu Joseph wrote and directed the original Malayalam-language Drishyam.','world'],
    ['Who directed Enthiran (2010)?','S. Shankar','Mani Ratnam','S. S. Rajamouli','Atlee','S. Shankar directed Enthiran, starring Rajinikanth and Aishwarya Rai Bachchan.','world'],
    ['Who directed Pather Panchali (1955)?','Satyajit Ray','Ritwik Ghatak','Guru Dutt','Bimal Roy','Pather Panchali was Satyajit Ray’s debut feature film.','world'],
    ['Who directed La La Land (2016)?','Damien Chazelle','Greta Gerwig','Rob Marshall','Baz Luhrmann','Damien Chazelle wrote and directed La La Land.','world'],
    ['Who composed the iconic themes for Star Wars?','John Williams','Hans Zimmer','Alan Silvestri','Howard Shore','John Williams composed the orchestral score for the original Star Wars film.','world'],
    ['Who directed the original Blade Runner (1982)?','Ridley Scott','Denis Villeneuve','David Fincher','James Cameron','Ridley Scott directed the original Blade Runner, with Harrison Ford as Deckard.','world'],
    ['Who directed Jawan (2023)?','Atlee','Karan Johar','Rajkumar Hirani','Rohit Shetty','Atlee directed Jawan, starring Shah Rukh Khan.','world']
  ];

  const modes = {sprint:{label:'CINE SPRINT',count:10,time:18},emoji:{label:'EMOJI DECODE',count:8,time:22},director:{label:"DIRECTOR'S CUT",count:8,time:22},daily:{label:'THE DAILY FIVE',count:5,time:24}};
  const STORE='tfbz_cinema_arcade_1';
  const rootData={best:0,plays:0,longest:0,dailyDate:'',dailyBest:0};
  function readData(){try{const x=JSON.parse(localStorage.getItem(STORE)||'{}');return Object.assign({},rootData,x && typeof x==='object'?x:{});}catch(_){return {...rootData};}}
  function saveData(d){try{localStorage.setItem(STORE,JSON.stringify(d));}catch(_){/* private browsing: scores remain only this session */}}
  function shuffle(arr,rng=Math.random){const a=arr.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
  function makeRng(seed){return ()=>{seed|=0;seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^(seed>>>15),1|seed);t^=t+Math.imul(t^(t>>>7),61|t);return ((t^(t>>>14))>>>0)/4294967296;};}
  function daySeed(){const d=new Date();const str=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');return {str,seed:Number(str.replace(/-/g,''))};}
  function normalize(row,type){if(type==='emoji')return {type:'emoji',emojis:row[0],q:row[1],a:row[2],other:row.slice(3,6),fact:row[6],region:row[7]};return {type,emojis:'',q:row[0],a:row[1],other:row.slice(2,5),fact:row[5],region:row[6]};}
  const banks={sprint:sprint.map(x=>normalize(x,'sprint')),emoji:emoji.map(x=>normalize(x,'emoji')),director:director.map(x=>normalize(x,'director'))};

  function setup(root){
    const el=s=>root.querySelector(s),els=s=>Array.from(root.querySelectorAll(s));
    const memory=readData();let filter='all',state=null,tickId=null;
    const ui={menu:el('[data-arcade-menu]'),play:el('[data-arcade-play]'),result:el('[data-arcade-result]'),record:el('[data-arcade-record]'),plays:el('[data-arcade-plays]'),streak:el('[data-arcade-streak]'),score:el('[data-arcade-score]'),number:el('[data-arcade-number]'),combo:el('[data-arcade-combo]'),timer:el('[data-arcade-timer]'),timerWrap:el('[data-arcade-timer-wrap]'),progress:el('[data-arcade-progress]'),progressFill:el('[data-arcade-progress-fill]'),mode:el('[data-arcade-mode]'),category:el('[data-arcade-category]'),emojis:el('[data-arcade-emojis]'),question:el('[data-arcade-question]'),clue:el('[data-arcade-clue]'),answers:el('[data-arcade-answers]'),feedback:el('[data-arcade-feedback]'),fifty:el('[data-arcade-fifty]'),skip:el('[data-arcade-skip]'),next:el('[data-arcade-next]')};
    function drawRecords(){ui.record.textContent=Number(memory.best||0).toLocaleString()+' PTS';ui.plays.textContent=String(memory.plays||0);ui.streak.textContent=String(memory.longest||0)+' 🔥';}
    function stopClock(){if(tickId!==null){clearInterval(tickId);tickId=null;}}
    function goMenu(){stopClock();state=null;ui.play.hidden=true;ui.result.hidden=true;ui.menu.hidden=false;drawRecords();ui.menu.scrollIntoView({block:'start',behavior:'smooth'});}
    function gameSet(name){
      const mode=modes[name];if(!mode)return null;
      let bank;if(name==='daily'){bank=[...banks.sprint,...banks.emoji,...banks.director];}else bank=banks[name];
      if(filter!=='all')bank=bank.filter(q=>q.region===filter);
      let rng=Math.random;if(name==='daily')rng=makeRng(daySeed().seed+(filter==='telugu'?11:filter==='world'?22:0));
      let picked=shuffle(bank,rng).slice(0,mode.count);
      if(picked.length!==mode.count){picked=shuffle([...banks.sprint,...banks.emoji,...banks.director].filter(q=>filter==='all'||q.region===filter),rng).slice(0,mode.count);}
      return picked.map(q=>({...q,choices:shuffle([q.a,...q.other],rng)}));
    }
    function start(mode){stopClock();const items=gameSet(mode);if(!items||items.length===0)return;state={name:mode,items,index:0,score:0,correct:0,streak:0,bestStreak:0,fiftyUsed:false,skipUsed:false,answered:false,remaining:0,deadline:0,choicesDisabled:[],max:modes[mode].time};ui.menu.hidden=true;ui.result.hidden=true;ui.play.hidden=false;ui.mode.textContent=modes[mode].label;showQuestion();ui.play.scrollIntoView({block:'start',behavior:'smooth'});}
    function updateTimer(){if(!state)return;state.remaining=Math.max(0,Math.ceil((state.deadline-Date.now())/1000));ui.timer.textContent=state.remaining+'s';ui.timerWrap.classList.toggle('is-urgent',state.remaining<=5);ui.timerWrap.style.setProperty('--time',String(state.remaining/state.max*100)+'%');if(state.remaining===0&&!state.answered)resolve(null,false);}
    function startClock(){stopClock();state.deadline=Date.now()+state.max*1000;updateTimer();tickId=setInterval(updateTimer,150);}
    function showQuestion(){if(!state)return;state.answered=false;const q=state.items[state.index];const total=state.items.length;ui.score.textContent=state.score.toLocaleString();ui.number.textContent=String(state.index+1).padStart(2,'0')+' / '+total;ui.combo.textContent=state.streak+' 🔥';ui.progress.setAttribute('aria-valuemax',String(total));ui.progress.setAttribute('aria-valuenow',String(state.index));ui.progressFill.style.width=state.index/total*100+'%';ui.category.textContent=(q.region==='telugu'?'TELUGU CINEMA':'WORLD CINEMA')+' / '+(q.type==='emoji'?'EMOJI RIDDLE':q.type==='director'?"BEHIND THE FRAME":'MOVIE TRIVIA');ui.question.textContent=q.q;ui.emojis.hidden=q.type!=='emoji';ui.emojis.textContent=q.emojis;ui.clue.hidden=true;ui.feedback.hidden=true;ui.feedback.className='tfbza__feedback';ui.next.hidden=true;ui.next.textContent=state.index===total-1?'SEE MY RESULTS →':'NEXT SCENE →';ui.answers.replaceChildren();q.choices.forEach((answer,i)=>{const btn=document.createElement('button');btn.type='button';btn.dataset.choice=String(i);const marker=document.createElement('span');marker.setAttribute('aria-hidden','true');marker.textContent=String(i+1).padStart(2,'0');const label=document.createElement('b');label.textContent=answer;btn.append(marker,label);btn.addEventListener('click',()=>resolve(answer,true));ui.answers.appendChild(btn);});ui.fifty.disabled=state.fiftyUsed;ui.fifty.querySelector('small').textContent=state.fiftyUsed?'USED':'1 LEFT';ui.skip.disabled=state.skipUsed;ui.skip.querySelector('small').textContent=state.skipUsed?'USED':'1 LEFT';startClock();}
    function resolve(choice,userAnswer){if(!state||state.answered)return;state.answered=true;stopClock();const q=state.items[state.index];const right=choice===q.a;let bonus=0;if(right){state.streak++;state.correct++;state.bestStreak=Math.max(state.bestStreak,state.streak);bonus=100+state.remaining*5+Math.min(6,state.streak-1)*20;state.score+=bonus;}else state.streak=0;ui.score.textContent=state.score.toLocaleString();ui.combo.textContent=state.streak+' 🔥';ui.progress.setAttribute('aria-valuenow',String(state.index+1));ui.progressFill.style.width=(state.index+1)/state.items.length*100+'%';Array.from(ui.answers.children).forEach(b=>{b.disabled=true;const v=b.querySelector('b')?.textContent;if(v===q.a)b.classList.add('is-correct');else if(v===choice)b.classList.add('is-wrong');else b.classList.add('is-dimmed');});ui.feedback.hidden=false;ui.feedback.classList.toggle('is-wrong',!right);ui.feedback.replaceChildren();const head=document.createElement('strong');head.textContent=right?'✅ CORRECT! +'+bonus.toLocaleString()+' POINTS':choice===null?'⏱ TIME’S UP!':userAnswer?'🎬 NOT THIS TIME!':'↪ SCENE SKIPPED';const fact=document.createElement('span');fact.textContent=q.fact;ui.feedback.append(head,fact);ui.next.hidden=false;ui.fifty.disabled=true;ui.skip.disabled=true;ui.next.focus({preventScroll:true});}
    function fifty(){if(!state||state.answered||state.fiftyUsed)return;state.fiftyUsed=true;const q=state.items[state.index];const wrong=shuffle(Array.from(ui.answers.children).filter(b=>b.querySelector('b')?.textContent!==q.a));wrong.slice(0,2).forEach(b=>{b.disabled=true;b.classList.add('is-dimmed');b.setAttribute('aria-label','Eliminated answer');});ui.fifty.disabled=true;ui.fifty.querySelector('small').textContent='USED';}
    function skip(){if(!state||state.answered||state.skipUsed)return;state.skipUsed=true;resolve(null,false);}
    function next(){if(!state||!state.answered)return;state.index++;if(state.index>=state.items.length){finish();return;}showQuestion();ui.question.focus({preventScroll:true});}
    function finish(){if(!state)return;stopClock();const finished=state;memory.plays=Number(memory.plays||0)+1;const record=finished.score>Number(memory.best||0);if(record)memory.best=finished.score;memory.longest=Math.max(Number(memory.longest||0),finished.bestStreak);if(finished.name==='daily'){const date=daySeed().str;if(memory.dailyDate!==date){memory.dailyDate=date;memory.dailyBest=0;}memory.dailyBest=Math.max(memory.dailyBest,finished.score);}saveData(memory);drawRecords();ui.play.hidden=true;ui.result.hidden=false;const n=finished.items.length;const ratio=finished.correct/n;const title=ratio>=.9?'BLOCKBUSTER LEGEND!':ratio>=.7?'BOX OFFICE SMASH!':ratio>=.5?'CROWD PLEASER!':'THE SEQUEL AWAITS!';el('[data-arcade-result-title]').textContent=title;el('[data-arcade-result-sub]').textContent=ratio>=.7?'You know your cinema. The marquee has your name on it.':'Every great film fan has an origin story. Ready for another round?';el('[data-arcade-final-score]').textContent=finished.score.toLocaleString();el('[data-arcade-final-correct]').textContent=finished.correct+'/'+n;el('[data-arcade-final-streak]').textContent=String(finished.bestStreak);el('[data-arcade-record-message]').textContent=record?'🏆 NEW PERSONAL RECORD!':finished.name==='daily'?'✦ Daily challenge complete. See you for the next premiere!':'✦ Keep building your cinema streak.';ui.result.scrollIntoView({block:'start',behavior:'smooth'});el('[data-arcade-result-title]').focus({preventScroll:true});}
    function share(){if(!state)return;const desc='🎬 I scored '+state.score.toLocaleString()+' points ('+state.correct+'/'+state.items.length+' correct) in TFIBuzzZone’s '+modes[state.name].label+'! Can you beat me? '+window.location.href;const showDone=()=>{const btn=el('[data-arcade-share]');const prev=btn.textContent;btn.textContent='COPIED! ✓';setTimeout(()=>btn.textContent=prev,1800);};if(navigator.share){navigator.share({title:'TFIBuzzZone Cinema Arcade',text:desc}).catch(()=>{});}else if(navigator.clipboard?.writeText){navigator.clipboard.writeText(desc).then(showDone).catch(()=>{});}else{const input=document.createElement('textarea');input.value=desc;document.body.appendChild(input);input.select();try{document.execCommand('copy');showDone();}catch(_){}input.remove();}}
    els('[data-arcade-filter]').forEach(btn=>btn.addEventListener('click',()=>{filter=btn.dataset.arcadeFilter;els('[data-arcade-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===btn)));}));
    els('[data-arcade-start]').forEach(btn=>btn.addEventListener('click',()=>start(btn.dataset.arcadeStart)));
    els('[data-arcade-home]').forEach(btn=>btn.addEventListener('click',goMenu));
    ui.fifty.addEventListener('click',fifty);ui.skip.addEventListener('click',skip);ui.next.addEventListener('click',next);
    el('[data-arcade-retry]').addEventListener('click',()=>{if(state)start(state.name);});
    el('[data-arcade-share]').addEventListener('click',share);
    root.addEventListener('keydown',e=>{if(!state||ui.play.hidden||state.answered||e.ctrlKey||e.metaKey||e.altKey||!['1','2','3','4'].includes(e.key)||['INPUT','TEXTAREA'].includes(document.activeElement?.tagName))return;const b=ui.answers.children[Number(e.key)-1];if(b&&!b.disabled){e.preventDefault();b.click();}});
    drawRecords();
  }
  function init(){document.querySelectorAll('[data-tfbz-arcade]').forEach(root=>{if(root.dataset.arcadeReady==='yes')return;root.dataset.arcadeReady='yes';setup(root);});}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
