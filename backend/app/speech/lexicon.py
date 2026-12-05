"""Curated practice words. Audio scores still come only from the assessment service."""

LEXICON = [
    {
        "word": "entrepreneur",
        "meaning": "A person who starts a business and accepts the risk.",
        "ipa_british": "/ˌɒn.trə.prəˈnɜː/",
        "ipa_american": "/ˌɑːn.trə.prəˈnɝː/",
        "syllables": ["on", "tre", "pre", "neur"],
        "stress": "The strongest stress is on the last syllable: on-tre-pre-NEUR.",
        "example": "She became an entrepreneur after her final-year project turned into a product.",
    },
    {
        "word": "comfortable",
        "meaning": "Feeling physically at ease, or not causing worry.",
        "ipa_british": "/ˈkʌmf.tə.bəl/",
        "ipa_american": "/ˈkʌmf.tər.bəl/",
        "syllables": ["comf", "ta", "ble"],
        "stress": "Stress the first syllable and keep the middle vowel short: COMF-ta-ble. The word is often two or three syllables, not four.",
        "example": "I feel comfortable presenting when I have practised the opening.",
    },
    {
        "word": "advertisement",
        "meaning": "A public notice that promotes a product or service.",
        "ipa_british": "/ədˈvɜː.tɪs.mənt/",
        "ipa_american": "/ˌæd.vərˈtaɪz.mənt/",
        "syllables": ["ad", "ver", "tise", "ment"],
        "stress": "British English stresses the second syllable (ad-VER-tise-ment). American English stresses the third (ad-ver-TISE-ment).",
        "example": "The advertisement used a short slogan that was easy to remember.",
    },
    {
        "word": "colleague",
        "meaning": "A person you work with.",
        "ipa_british": "/ˈkɒl.iːɡ/",
        "ipa_american": "/ˈkɑː.liːɡ/",
        "syllables": ["col", "league"],
        "stress": "Stress the first syllable: COL-league. It does not rhyme with 'league' as a separate stressed word.",
        "example": "I asked a colleague to review the slide before the meeting.",
    },
    {
        "word": "schedule",
        "meaning": "A plan of times for tasks or events.",
        "ipa_british": "/ˈʃedʒ.uːl/",
        "ipa_american": "/ˈskedʒ.uːl/",
        "syllables": ["sched", "ule"],
        "stress": "British English usually starts with a 'sh' sound. American English usually starts with a 'sk' sound. Stress the first syllable.",
        "example": "The schedule slipped because the review took longer than we expected.",
    },
    {
        "word": "particularly",
        "meaning": "Especially, or more than usual.",
        "ipa_british": "/pəˈtɪk.jə.lə.li/",
        "ipa_american": "/pərˈtɪk.jə.lɚ.li/",
        "syllables": ["par", "tic", "u", "lar", "ly"],
        "stress": "Stress the second syllable: par-TIC-u-lar-ly. Do not drop the middle so heavily that the word becomes unclear.",
        "example": "I am particularly interested in how the model handles missing data.",
    },
    {
        "word": "determine",
        "meaning": "To find out or decide something.",
        "ipa_british": "/dɪˈtɜː.mɪn/",
        "ipa_american": "/dɪˈtɝː.mɪn/",
        "syllables": ["de", "ter", "mine"],
        "stress": "Stress the second syllable: de-TER-mine. The last syllable is light.",
        "example": "We need to determine why the results changed after the update.",
    },
    {
        "word": "library",
        "meaning": "A place or collection where books and other materials are kept.",
        "ipa_british": "/ˈlaɪ.brər.i/",
        "ipa_american": "/ˈlaɪ.brer.i/",
        "syllables": ["li", "brar", "y"],
        "stress": "Keep the 'r' after the 'b' audible: LI-brar-y, not 'lie-berry', if you are aiming for a careful pronunciation.",
        "example": "I revised the presentation in the library before class.",
    },
    {
        "word": "thorough",
        "meaning": "Complete and careful.",
        "ipa_british": "/ˈθʌr.ə/",
        "ipa_american": "/ˈθɝː.oʊ/",
        "syllables": ["thur", "ough"],
        "stress": "Start with the unvoiced 'th', not 't' or 'd'. One strong syllable is enough in careful British speech.",
        "example": "She gave a thorough answer and then offered an example.",
    },
    {
        "word": "February",
        "meaning": "The second month of the year.",
        "ipa_british": "/ˈfeb.ru.ər.i/",
        "ipa_american": "/ˈfeb.ru.er.i/",
        "syllables": ["Feb", "ru", "ar", "y"],
        "stress": "The careful form keeps the first 'r': FEB-roo-air-ee. Many speakers simplify it, so choose the form that matches your accent model and stay consistent.",
        "example": "The internship begins in February, so I am preparing the interview now.",
    },
    {
        "word": "specific",
        "meaning": "Exact and clearly identified.",
        "ipa_british": "/spəˈsɪf.ɪk/",
        "ipa_american": "/spəˈsɪf.ɪk/",
        "syllables": ["spe", "cif", "ic"],
        "stress": "Stress the second syllable: spe-CIF-ic. Avoid adding an extra vowel at the start.",
        "example": "Could you give a specific example from your project?",
    },
    {
        "word": "develop",
        "meaning": "To grow or create something over time.",
        "ipa_british": "/dɪˈvel.əp/",
        "ipa_american": "/dɪˈvel.əp/",
        "syllables": ["de", "vel", "op"],
        "stress": "Stress the second syllable: de-VEL-op. There is no extra syllable after 'dev'.",
        "example": "I want to develop a tool that helps students practise speaking.",
    },
]


def find_lexicon_word(word: str) -> dict | None:
    target = word.strip().lower()
    for entry in LEXICON:
        if entry["word"] == target:
            return entry
    return None
