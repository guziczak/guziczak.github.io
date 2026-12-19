# Plik ↔ QR

Konwerter pojedynczych i animowanych kodów QR, działający lokalnie w przeglądarce. Adres: https://guziczak.github.io/wireguard-qr/

## Transfer między laptopami

1. Otwórz stronę na obu laptopach i ustaw ekrany naprzeciwko siebie. Na pierwszym wybierz **Utwórz QR → Wybierz pliki**, potem **Duży widok QR**.
2. Na drugim laptopie wybierz **Odczytaj QR → Uruchom kamerę**. Zmieść kod z całym białym marginesem w podglądzie. W przypadku dużego transferu najpierw rozwiń **Duży plik i wznawianie** i włącz zapis.
3. Dla serii wybierz **Odtwórz serię** na pierwszym laptopie. Na drugim poczekaj na zakończenie odbioru i wybierz **Pobierz plik**. Potwierdzenie możesz przekazać w drugą stronę, pokazując ekran odbiornika kamerze nadajnika.

Zacznij z jednym kodem. Dla przykładu **Test 100 KiB** pierwsze nadanie danych wraz z opisami przy domyślnych 384 B i dwóch zmianach na sekundę trwa nominalnie 2 min 22 s. Jeśli kamera nadąża, w **Ustawieniach transferu** wypróbuj poziomy układ 2 × 1. Na odbiorniku ustaw ten sam układ w sekcji **Układ i kadr kamery**. Opcjonalna **Kalibracja** mierzy bieżący układ w około 30 sekund.

### Automatyczne potwierdzenia

Dla serii i dużych plików możesz włączyć odczyt zwrotny w trakcie nadawania. Na obu laptopach użyj aktualnej wersji aplikacji.

1. Na odbiorniku w **Odbiorze pliku** zaznacz **Pokazuj potwierdzenia QR** i uruchom kamerę. Po odczytaniu opisu pliku pojawi się kod z postępem.
2. Na nadajniku wybierz **Włącz kamerę do potwierdzeń**. Ustaw laptopy tak, aby każda kamera widziała wszystkie kody drugiej strony z białym marginesem. Wybierz **Odtwórz serię**. Kamerę nadajnika możesz też włączyć podczas odtwarzania.
3. Po sprawdzeniu pliku odbiornik wyłącza swoją kamerę i udostępnia wynik. Zostaw końcowy QR widoczny, aż nadajnik pokaże **Odbiór potwierdzony**. Na odbiorniku kliknij **Pobierz plik**.

Odbiornik odświeża QR mniej więcej raz na sekundę. Nadajnik porównuje przyrost nowych fragmentów w kolejnych oknach trwających co najmniej 3,5 s. Zmienia tempo o jeden poziom i cofa przyspieszenie, jeśli nie poprawiło wyniku o co najmniej 3%. Po pierwszym przebiegu danych najpierw uzupełnia wskazane braki. Automatyczne potwierdzenie zatrzymuje nadawanie po sprawdzeniu pliku. Zapis do folderu pobierania wymaga osobnego kliknięcia.

Jeśli przez 5 s nie ma nowego potwierdzenia, nadajnik wraca do standardowych napraw i nadal szuka kodu. **Wyłącz kamerę** wyłącza automatyczny dobór tempa bez przerywania serii. Przy jednej kamerze możesz przekazać postęp ręcznie przyciskami **Uzupełnij brakujące** i **Zeskanuj potwierdzenie**. Kod wyniku kalibracji przekazuje się osobno.

### Prezentacja QR

W **Dużym widoku QR** wybierz **Prezentacja QR**. Kody zachowują położenie po zniknięciu przycisków. Poruszenie myszą lub klawisz Tab przywraca sterowanie. Esc kończy prezentację. Gdy przeglądarka odrzuci żądanie pełnego ekranu, prezentacja pozostaje w karcie. Aplikacja próbuje utrzymać włączony ekran podczas prezentacji, jeśli przeglądarka na to pozwala.

## Instalacja i praca offline

Otwórz aplikację przez HTTPS na obu laptopach. Przy pierwszej wizycie potrzebne jest połączenie z witryną. Poczekaj na komunikat **Aplikacja gotowa do pracy offline** pod konwerterem. Następnie możesz otworzyć ten sam adres w tym samym profilu przeglądarki bez sieci. Jeśli przeglądarka udostępnia instalację, użyj **Zainstaluj aplikację** lub polecenia w jej menu. Możesz również pozostać przy zwykłej karcie.

Service worker działa w katalogu aplikacji. Zapisuje w Cache Storage tylko jej stronę, skrypty, style, ikony i manifest. Oddzielny magazyn OPFS służy do jawnie włączanego zapisu dużych transferów. Przeglądarka może usunąć dane witryny, na przykład przy braku miejsca. Przed pracą bez połączenia sprawdź ponowne otwarcie strony offline. Zakończ transfer przed zamknięciem okna. Aktualizacja zainstalowana w tle zacznie działać po zamknięciu wszystkich kart i okien aplikacji korzystających z poprzedniej wersji.

## Użycie

Możesz zacząć od **Kalibracji**, bez wybierania pliku. Strona sama tworzy sztuczne kody do ustawienia kamery i pomiaru. Po przekazaniu wyniku QR-em zachowuje wybraną siatkę, gęstość, korekcję M/L i tempo w aktualnej karcie; później wybierasz właściwy plik i tworzysz serię z tymi ustawieniami. Kalibrację można też przeprowadzić po wyborze pliku — pozostaje on w pauzie, a próbne kody nie zawierają jego danych.

Na odbiorniku karta **Odczytaj QR** ma dwa tryby: **Odbiór pliku** i **Kalibracja**. Wybór jest zachowywany do ręcznego przełączenia; samo przełączanie nie usuwa odebranych fragmentów ani mapy i nie uruchamia kamery. **Kalibracja przyjmuje wyłącznie próbne CAL**: zwykłe, puste, obce i błędnie rozpoznane kody nie przełączają widoku ani nie zatrzymują aparatu. Ręcznie wybrany **Odbiór pliku** pomija CAL. Dopóki nie wybrano trybu ręcznie, pierwszy poprawny CAL może automatycznie otworzyć kalibrację. Po END nadal pozostaje ona wybrana; przed przesyłaniem pliku przełącz na **Odbiór pliku**. Poprawnie odebrany plik pozostaje dostępny w swoim widoku.

1. **Utwórz QR:** przeciągnij jeden lub kilka plików albo użyj przycisku wyboru. Kilka plików zostanie lokalnie skompresowanych do `pliki.zip` i wysłanych małą serią, jeśli archiwum zmieści się w jej limicie. Gotowe archiwum ZIP jest przesyłane bez ponownego pakowania. Pozostałe pliki do 2 953 bajtów otrzymują w trybie automatycznym zwykły QR, pliki do 10 MiB — serię w pamięci, a większe, do **200 MiB** — domyślnie duży transfer ze wznawianiem. Wyjątek: zaznaczona opcja **Zmniejsz pojedynczy plik serii przez ZIP** pozwala najpierw spróbować kompresji pojedynczego pliku do 32 MiB, także w przedziale 10–32 MiB. Jawny wybór dużego trybu zawsze pomija pakowanie i może być użyty również dla mniejszego pliku.
2. **Seria:** ustaw **Kolumny** od 1 do 5 oraz **Wiersze** od 1 do 4, a następnie „Odtwórz serię”. Można pokazać od jednego do dwudziestu niezależnych QR naraz, także w układach 3 × 2, 4 × 2, 5 × 3 i 5 × 4. Domyślne tempo to 2 zmiany całej siatki/s, z wyborem **1/s, 2/s, 5/s, 10/s, 15/s i 20/s**. Przykładowo siatka 2 × 2 przy 5 zmianach/s pokazuje do 20 kodów/s. Dostępne są pauza, ręczny wybór części oraz „Duży widok QR”. Seria zaczyna w pauzie, a ukrycie karty zatrzymuje odtwarzanie. Gęste siatki i wysokie tempo są eksperymentalne: ich przydatność sprawdź kalibracją i czasem odbioru na swoich urządzeniach.
3. **Odczytaj QR:** wybierz jeden lub wiele obrazów albo ustaw takie same kolumny i wiersze odbiornika i uruchom kamerę. Zmieść całą siatkę z białymi marginesami w kadrze. Odbiornik może dołączyć w dowolnym momencie serii; opis pliku jest regularnie powtarzany. Odbiornik pokazuje przyrost niezależnych porcji danych, postęp składania oraz rzeczywistą szybkość odbioru. Po odtworzeniu całości i sprawdzeniu zgodności można pobrać plik.
4. **Reset odbioru:** odrzuć bieżący odbiór w pamięci. Zatrzymanie kamery i przełączanie zakładek zachowują postęp małej serii; odświeżenie strony go usuwa. Trwale zapisane segmenty dużego transferu pozostają dostępne po resecie.
5. **Wyczyść:** usuń pliki, fragmenty i wyniki z bieżącego widoku. Duże segmenty usuwa osobny przycisk **Usuń zapisany transfer**, po potwierdzeniu. Pobrane pliki i zrzuty ekranu usuwa się oddzielnie.

Dla konfiguracji WireGuarda **zwykły pojedynczy QR** zawiera bezpośrednio treść pliku klienta `.conf`, bez adresu strony, JSON, kodowania base64 ani własnego nagłówka. Aplikacja WireGuard może zeskanować go bezpośrednio. **Serię należy odebrać na tej stronie**, pobrać odtworzony `.conf`, a następnie zaimportować go z pliku w WireGuardzie. Skaner WireGuarda nie składa naszego formatu wieloczęściowego. Narzędzie nie konfiguruje serwera VPN i nie generuje kluczy.

Sekcja **Przykładowe pliki** zawiera przykłady pojedynczego QR, serii pięciu kodów danych (1 920 bajtów, 384 bajty na część), ZIP-a utworzonego z trzech plików, **Test 100 KiB** z powtarzalnymi danymi binarnymi oraz **Duży plik · 4 MiB**, składający się z dwóch segmentów dużego transferu. Serie obejmują też opisy i kody naprawcze, dlatego liczba widocznych QR może być większa od liczby części danych. Dane są demonstracyjne i nie zawierają działających kluczy VPN.

## Duży plik lub gotowy ZIP do 200 MiB

Duży tryb **v4** przenosi jeden wybrany plik przez QR, zachowując jego bajty. Limit **200 MiB (209 715 200 B)** dotyczy rozmiaru rzeczywiście wysyłanego pliku. Dla ZIP-a liczy się wielkość archiwum, niezależnie od liczby plików i rozmiaru po rozpakowaniu. Strona nie wyodrębnia jego zawartości i nie kompresuje go ponownie. Projekt z wieloma katalogami należy wcześniej zapakować na urządzeniu.

Plik dzielony jest na segmenty po **2 MiB**; ostatni może być krótszy. Nadajnik najpierw oblicza sumy segmentów, czytając je kolejno, a w czasie nadawania utrzymuje tylko bieżący segment. Odbiornik składa ten segment, sprawdza jego SHA-256 i zapisuje go lokalnie. Pamięć potrzebna do danych aktywnego dekodera zależy od rozmiaru segmentu. Pełne 200 MiB nie jest składane w jednym buforze RAM.

### Rozpoczęcie i odbiór

1. Na nadajniku wybierz jeden gotowy plik. Tryb automatyczny domyślnie przechodzi na duży transfer powyżej 10 MiB. Przy włączonej opcji kompresji plik do 32 MiB może najpierw przejść próbę pakowania do małej serii; gotowy ZIP nie jest rekompresowany. Jawny wybór dużego trybu zawsze przesyła oryginał bez pakowania i umożliwia próbę na mniejszym pliku, np. **Duży plik · 4 MiB**.
2. Na odbiorniku rozwiń **Duży plik i wznawianie** i wybierz **Włącz zapis i wznawianie**. W ten sposób włączasz przechowywanie odebranych segmentów w lokalnym magazynie tej strony — OPFS. Aplikacja sprawdza dostępność zapisu i blokady chroniącej przed jednoczesnym użyciem magazynu przez drugą kartę.
3. Wybierz zgodne kolumny i wiersze na obu urządzeniach, uruchom kamerę i odtwarzanie. Można wcześniej dobrać tempo próbą; w dużym trybie jej syntetyczne kody mają taki sam narzut jak pakiety v4.
4. Obserwuj oddzielnie **trwale zapisane segmenty** oraz postęp bieżącego segmentu. Za ukończony uznawany jest dopiero segment sprawdzony i zapisany. Zwrotny QR potwierdza wyłącznie takie segmenty.
5. Po odebraniu wszystkich segmentów strona sprawdza ich uporządkowaną sumę i sekwencyjnie tworzy końcowy plik. Pobieranie staje się dostępne po zakończeniu sprawdzania i zapisu.

Przy włączonym automatycznym przechodzeniu i aktualnych potwierdzeniach nadajnik utrzymuje bieżącą część do potwierdzenia zapisu. Potem przechodzi od razu do jednej z brakujących części, pomijając pozostałe kody naprawcze zapisanej części.

Bez bieżących potwierdzeń nadajnik domyślnie przechodzi między segmentami automatycznie. Dla każdego pokazuje wszystkie porcje źródłowe, następnie wybrany **Zapas kodów naprawczych na część**: **25%, 50% lub 100%** liczby porcji źródłowych, z zaokrągleniem w górę. Domyślne 100% oznacza tyle samo napraw co danych. Potem wybiera kolejny segment i cyklicznie wraca do wcześniejszych. Manifesty są dodatkowe. Mniejszy zapas skraca przebieg, ale może pozostawić więcej nieukończonych segmentów. Wyłączenie automatycznego przechodzenia zatrzymuje nadajnik na bieżącym segmencie i pozwala kontynuować jego naprawę bez limitu; dostępny jest też wybór segmentu ręcznie.

Po przekazaniu zbiorczego QR z postępem nadajnik wybiera wyłącznie brakujące segmenty. Jeśli pozostał tylko jeden, prowadzi jego naprawę bez automatycznego opuszczania go. Skończony przebieg naprawczy nie gwarantuje, że segment dotarł: potwierdza to dopiero zapis po stronie odbiornika. Przechodzenie między nieukończonymi segmentami może odrzucić ich częściowy stan w RAM, dlatego przy słabym odczycie warto zatrzymać się na jednym i zmniejszyć tempo.

### Wznawianie po przerwie

Po otwarciu strony ponownie włącz zapis. Jeśli jest już włączony i chcesz przywrócić wynik po resecie, użyj **Wznów zapisany transfer**. W trakcie składania segmentu przycisk jest zablokowany, aby nie skasować postępu w pamięci. Przekazanie potwierdzenia podczas odbioru tej samej brakującej części zachowuje aktywną sesję nadajnika. Strona ponownie sprawdzi zapisane segmenty; uszkodzone lub niekompletne nie są potwierdzane jako odebrane. Na nadajniku ponownie wybierz **dokładnie ten sam plik z tą samą nazwą**, a następnie przekaż mu QR z listą braków. Tożsamość całego pliku pozostaje stała również po zmianie gęstości 384/600 B, tempa, układu kodów lub ponownym otwarciu strony. Nowa wewnętrzna sesja segmentu może odrzucić częściowy postęp aktualnej części, ale nie usuwa wcześniej zapisanych segmentów.

Po zamknięciu strony mogą przepaść nieukończone dane bieżącego segmentu. **Reset odbioru** i **Wyczyść** nie kasują trwałych segmentów. Służy do tego **Usuń zapisany transfer**, wymagający osobnego potwierdzenia. Opuszczenie strony zwalnia blokadę magazynu, zachowując zatwierdzone dane. Wyczyszczenie danych witryny w przeglądarce również usuwa możliwość wznowienia.

Tożsamość v4 jest SHA-256 kanonicznego opisu i uporządkowanych sum SHA-256 segmentów. **Nie jest zwykłym SHA-256 całego pliku**. Końcowa kontrola sprawdza tę tożsamość oraz faktycznie zapisane bajty wszystkich segmentów.

### Miejsce i obsługa przeglądarki

Magazyn zachowuje segmenty oraz złożony wynik, dlatego potrzebne jest około **dwukrotności rozmiaru pliku i dodatkowy zapas** — dla 200 MiB około 400 MiB oraz miejsce na metadane i pracę przeglądarki. Pobranie kopii pliku może wymagać kolejnego miejsca w zwykłym katalogu pobierania. Limit miejsca, tryb prywatny oraz polityka przechowywania danych witryny mogą wpływać na dostępność zapisu.

Duży odbiór wymaga dostępnego OPFS z `createWritable()` oraz Web Locks. Aplikacja sprawdza te możliwości przed rozpoczęciem i zgłasza niedostępność zamiast pozornie rozpoczynać trwały zapis. Nie ma gwarancji obsługi każdego Safari, telefonu ani wbudowanej przeglądarki aplikacji; najpierw sprawdź próbkę 4 MiB na swoich urządzeniach. Mała seria pozostaje dostępna bez trwałego magazynu.

Segmenty i wznawianie umożliwiają kontynuowanie długiego odbioru. Prędkość nadal wyznaczają ekran, kamera i skuteczność rozpoznawania QR. Domyślny przebieg z równą liczbą danych i napraw wysyła znacznie więcej symboli niż sam plik; przy dużych archiwach trzeba liczyć się z wielogodzinnym transferem.

## Siatka kodów i kalibracja

Każde pole siatki zawiera zwykły, kwadratowy QR z osobnym pakietem jednej serii. Odbiornik śledzi pola oddzielnie i przyjmuje każdy poprawny odczyt niezależnie. Nie trzeba odczytać wszystkich kodów z jednej zmiany obrazu jednocześnie, aby składać plik. Pobranie klatki PNG zachowuje widoczny układ; przy imporcie obrazu wybierz odpowiadające mu kolumny i wiersze. Ten sam plik można nadawać w każdej z 20 siatek: 1–5 kolumn × 1–4 wiersze, maksymalnie 5 × 4. Liczba pól nie zmienia formatu jego pakietów ani integralności danych.

Więcej pól nie gwarantuje szybszego odbioru. Na tym samym ekranie każdy kod staje się mniejszy, a dekoder ma więcej pracy. Przykładowo 2 kody po 384 B przy 5 zmianach/s dają nominalnie 3 840 B/s porcji danych — tyle samo co jeden kod po 384 B przy 10 zmianach/s. Dłuższa obecność kodu na ekranie może pomagać, ale utrata czytelności może zniwelować korzyść. Siatki 3 × 2, 4 × 2, 5 × 3 i 5 × 4 wymagają szczególnie starannego pomiaru. Manifesty, pominięte odczyty i zależne równania zmniejszają skuteczną szybkość. Ostatecznie porównuj czas odbioru tego samego pliku do końcowej weryfikacji.

Kalibracja generuje numerowane dane testowe o rozmiarze odpowiadającym właściwym pakietom. **Nie wymaga wyboru ani tworzenia pliku.** Rozwiń sekcję **Kalibracja** pod polem wyboru pliku. Przycisk **Kalibracja** uruchamia próbę tylko po stronie nadawcy. Na odbiorniku wybierz **Odczytaj QR → Kalibracja → Uruchom kamerę**. Jeżeli plik jest już wybrany na nadajniku, pozostaje zachowany w pauzie; próbne kody nie zawierają jego bajtów. Najpierw ustawiasz kadr na nieruchomych kodach, a dopiero osobnym przyciskiem uruchamiasz pomiar.

### Zakres i czas próby

Domyślnie wybrana jest opcja **Tylko bieżący układ**. Opcja **Wszystkie układy poziome i 1 QR** sprawdza 11 siatek, w tym **1 × 1, 2 × 1, 3 × 1, 4 × 1, 5 × 1, 3 × 2, 4 × 2, 5 × 2, 4 × 3, 5 × 3 i 5 × 4**. Dla więcej niż jednego kodu liczba kolumn musi być większa od liczby wierszy. Nie ma prób pionowych ani kwadratowych układów wielu QR. Pomiar zaczyna od 1 × 1, a kończy na 5 × 4. Przed rozpoczęciem widać plan układów, gęstości i tempa oraz łączny czas. **Tylko bieżący układ** sprawdza jedną poziomą siatkę lub pojedynczy QR; przy innym układzie przycisk startu jest nieaktywny i pojawia się wyjaśnienie. Dostępne jest też **Szybkie porównanie 4 układów** (1×1, 2×1, 3×1, 3×2).

| Porównywane układy | Zakres kalibracji | Profile | Czas po rozpoczęciu pomiaru |
| --- | --- | ---: | ---: |
| Tylko bieżący układ — domyślnie | Podstawowy: 384/600 B, po 2/5/10 zmian/s | 6 | około 30 s |
| Tylko bieżący układ | Pełny: 384/600 B, po 2/5/10/15/20 zmian/s | 10 | około 50 s |
| Cztery wskazane układy | Podstawowy | 24 | około 120 s |
| Cztery wskazane układy | Pełny | 40 | około 200 s |
| Jeden QR i dziesięć układów poziomych | Podstawowy | 66 | około 330 s (5 min 30 s) |
| Jeden QR i dziesięć układów poziomych | Pełny | 110 | około 550 s (9 min 10 s) |

Domyślny zakres jest podstawowy. Jeden profil obejmuje 1 sekundę na zmianę ustawień i **4 sekundy numerowanych paczek pomiarowych**. Nieruchomy etap ustawienia przed próbą nie ma limitu czasu i nie wchodzi do podanych wartości. Hz oznacza zmiany całej siatki na sekundę, a 384/600 B — dane testowe w jednym kodzie. Poziom korekcji M/L pozostaje stały w ramach próby.

### Przebieg kalibracji

1. Otwórz nadajnik i wybierz korekcję M/L, zakres oraz porównywane układy. Dla próby jednej siatki ustaw również kolumny i wiersze. **Plik możesz wybrać po kalibracji.** Jeśli jest już wybrany, nie trzeba go usuwać ani zastępować przykładem.
2. Na nadajniku rozwiń **Kalibracja** i rozpocznij próbę. Domyślnie nadajnik pokazuje kody wybranego układu, początkowo jeden QR. Pełne porównanie zaczyna od ustawienia kadru na 20 kodach w siatce 5 × 4, a szybkie od sześciu kodów w siatce 3 × 2. Każdy kod ustawienia zawiera 40 B opisu próby. Właściwy pomiar używa gęstszych kodów z danymi testowymi.
3. Na odbiorniku wybierz **Kalibracja** i osobno uruchom kamerę. Rozwiń **Układ i kadr kamery**, aby w razie potrzeby ustawić siatkę odpowiadającą widocznym kodom. Jeżeli wcześniej odbierano fragmenty pliku, najpierw wybierz **Reset odbioru**. Wybrany tryb pozostaje aktywny, nawet gdy kamera zobaczy inny kod. Wskaźnik pokazuje liczbę kodów odczytywanych obecnie; po utracie obrazu wygasa. Komunikat o stabilnym odczycie wynika z powtarzanych rozpoznań. Nie jest pomiarem ostrości aparatu i nie przewiduje jeszcze szybkości animacji.
4. Gdy wszystkie pola są czytelne, na nadajniku wybierz **2. Rozpocznij pomiar**. Zachowaj tę samą odległość, rozmiar widoku i oświetlenie przez całą próbę. Ruchome kody pozostają syntetyczne. Przy zmianie profilu odbiornik dopasowuje siatkę skanera bez ponownego uruchamiania kamery.
5. Po zakończeniu zostaw na nadajniku kod końca próby, aż odbiornik pokaże raport. Jeśli odbiornik dobrał profil, wybierz **Pokaż wynik nadajnikowi**, a na nadajniku **Zeskanuj potwierdzenie**. Wynik przechodzi wyłącznie przez QR; nie potrzeba serwera, Wi-Fi ani kanału sieciowego między urządzeniami. Nadajnik przyjmuje tylko wynik swojej bieżącej próby.
6. Wynik ustawia siatkę, gęstość, korekcję M/L i tempo. **Jeśli nie wybrano pliku, ustawienia czekają w aktualnej karcie na jego późniejszy wybór.** Jeśli plik jest już wybrany, nadajnik przygotowuje go ponownie z przyjętymi ustawieniami. Seria pozostaje w pauzie. Odbiornik ustawia zwycięską siatkę przed wznowieniem kamery. Po kalibracji bez pliku pierwsza przygotowana seria wraca do dużego widoku QR, aby zachować rozmiar kodów użyty przy pomiarze. Po przygotowaniu pliku na odbiorniku wybierz **Odbiór pliku**, następnie **Wróć do skanowania**, a na nadajniku **Odtwórz serię**. Dla małej serii, jeśli wcześniej odbierano już plik, użyj najpierw **Reset odbioru**: jej fragmentów sprzed zmiany gęstości nie można połączyć z nową sesją. W dużym transferze v4 zweryfikowane i zapisane segmenty pozostają zgodne; od początku może być składany tylko bieżący nieukończony segment. Przekaż kod braków, aby nadajnik pominął zapisane części.

**Zatrzymaj próbę**, przełączenie zakładki lub ukrycie strony przerywa kalibrację. Jeśli wybrano plik, wraca jego widok w pauzie; bez pliku wraca pusty widok gotowy do wyboru pliku lub kolejnej próby. Przełączenie dużego widoku podczas właściwego pomiaru również go przerywa, ponieważ zmienia wielkość kodów. Ustaw docelowy widok przed pomiarem. Po ponownym rozpoczęciu przerwanej próby użyj **Zresetuj próbę** na odbiorniku. Ręczna zmiana kadru kamery albo siatki odbioru wymaga nowej próby dla tych warunków.

Przyjęte ustawienia dotyczą bieżącej karty przeglądarki. Nie są zapisywane w `localStorage` ani przywracane po odświeżeniu strony. Późniejsze wybranie pliku nie zeruje siatki, gęstości, korekcji ani tempa. Ustawienia serii nie zmieniają zasad zwykłego pojedynczego QR: mały plik w trybie automatycznym nadal może otrzymać bezpośredni kod, a nie animowaną serię.

### Co oznacza wynik

Widok **Kalibracja** pokazuje u góry aktualne **kolumny × wiersze kodów**, **tempo w Hz** oraz **moduły pojedynczego QR**. To różne wielkości: siatka 2 × 2 oznacza cztery QR na ekranie, natomiast np. 85 × 85 modułów opisuje liczbę małych pól wewnątrz jednego kodu. Liczba modułów wynika z rozmiaru testowego pakietu i korekcji M/L; nie jest rozdzielczością aparatu.

Mapa zawiera osobne tabele dla **384 B** i **600 B danych na kod**. Wiersze odpowiadają badanym układom QR, a kolumny — tempu w Hz. Pełny plan daje 11 wierszy w każdej tabeli: jeden QR i dziesięć układów poziomych. Szybkie porównanie daje cztery wiersze, a **Tylko bieżący układ** jeden wiersz wybranej siatki. W etapie ustawiania odbiornik odróżnia rzadkie kody 40 B od planowanej gęstości pomiaru. Każda komórka pokazuje liczbę odebranych i oczekiwanych paczek oraz stan profilu:

- **Oczekujący / nieprzetestowany:** profil jeszcze nie został zakończony ani rozpoczęty jako pomiar. Nieruchome ustawianie kadru nie daje wyniku i nie powoduje oznaczenia innych profili jako nieudanych.
- **W trakcie:** odbiornik zbiera paczki bieżącego profilu. Liczniki aktualizują się na żywo, również gdy nadal trwa ten sam profil. Zebranie kompletu nie kończy jego okna pomiarowego przed czasem.
- **Przeszło bez luk — zielony:** zakończony profil ma komplet oczekiwanych paczek we wszystkich czterech oknach.
- **Wykryto braki — czerwony:** profil został zakończony, a część oczekiwanych paczek nie dotarła. Po zakończeniu całej próby dotyczy to również profili pominiętych w całości.

Znaczenie stanów jest podane tekstem i symbolami, nie tylko kolorem. Nad mapą są liczniki profili w każdym stanie. Przed pierwszym CAL widok jest pusty i czeka na plan nadajnika — nie zawiera przykładowych wyników. **Zresetuj próbę** usuwa sam pomiar i zostawia wybrany widok kalibracji z pustą mapą. Przycisk pojawia się przy odebranej próbie; nie trzeba resetować pustego widoku. Szczegółowe wyniki oraz rozbicie na sekundy są dostępne pod mapą.

Raport pokazuje dla każdego profilu liczbę otrzymanych i oczekiwanych paczek, procent kompletności, liczbę braków oraz średnią liczbę odczytanych bajtów testowych/s. Rozbicie na **cztery okna po jednej sekundzie nadawania** pozwala zobaczyć, czy luki występowały przez całą próbę, czy skupiły się w jej części. Duplikaty nie powiększają wyniku; etap ustawienia nie jest doliczany. Braki obejmują całą drogę od przygotowania i wyświetlenia paczki do jej odczytu. Profil pominięty w całości pozostaje widoczny z zerowym odbiorem.

**100% oznacza odebranie wszystkich oczekiwanych unikalnych paczek danego profilu w tej próbie.** Domyślnie aplikacja proponuje najszybszy profil bez luk. Dołączenie po rozpoczęciu profilu może obniżyć jego wynik.

Na odbiorniku można wybrać **Dobierz tempo według skutecznej prędkości**, także po zakończeniu pomiaru. W próbie v6 aplikacja porówna liczbę bajtów unikalnych paczek odebranych przez 4 sekundy. Wymaga odczytania co najmniej trzech różnych zmian obrazu. Przy remisie preferuje wyższą kompletność. Może wybrać profil z lukami i wskazuje liczbę braków. Czas późniejszych napraw może zniwelować zysk. Po zmianie wyboru wyświetl ponownie kod wyniku.

To najlepszy wynik **spośród zmierzonych ustawień w krótkiej próbie**, bez gwarancji bezstratnego wielogodzinnego transferu. Próba nie sprawdza wszystkich możliwych warunków ani niewybranych siatek. Nie mierzy także czasu zapisu i końcowej weryfikacji pliku. Po zmianie odległości, oświetlenia, rozmiaru kodów lub korekcji powtórz pomiar i potwierdź efekt pełnym odbiorem pliku.

**Import obrazów próby sprawdza kompletność paczek, a nie wydajność kamery.** W takiej sesji zwrotny wynik kalibracji jest niedostępny, nawet gdy obrazy zawierają komplet. Aby dobrać tempo, zresetuj próbę i przeprowadź ją kamerą na żywo. Obraz gotowego wyniku SET można wczytać na nadajniku tak jak inne potwierdzenia.

Nowa kalibracja pozioma używa **CAL/SET v6**, odrębnego od wersji protokołu pliku. Obie strony należy odświeżyć przed próbą. Odbiornik zachowuje zgodność z CAL/SET v1–v5, w tym dawne plany czterech i piętnastu siatek oraz dziesięciu poziomych siatek v5; ich indeksy i bajty nie zostały zmienione. Gdy plik jest już wybrany, paczki pomiarowe odpowiadają jego trybowi: 424/640 B dla małej serii albo 476/692 B dla dużego transferu. Bez pliku używane są większe pakiety testowe, aby próba uwzględniała narzut przyszłego dużego transferu. Krótkie kody 40 B służą ustawieniu kadru i zakończeniu próby; nie zastępują pełnych paczek pomiarowych. Oznaczenie rozmiaru próby jest związane z jej sesją.

W sekcji **Ustawienia transferu** domyślna korekcja **M** zapewnia większą nadmiarowość wewnątrz QR. Eksperymentalne **L** może dla tej samej porcji danych zmniejszyć liczbę modułów, kosztem słabszej korekcji uszkodzonych fragmentów obrazu. To odrębna warstwa od kodów naprawczych całej serii. Próba dobiera tempo i gęstość dla aktualnie wybranego M/L; nie przełącza automatycznie poziomu korekcji.

**Kadr kamery** oferuje **Automatycznie**, **Szeroki · 16:9** i **Klasyczny · 4:3**. Są to preferencje przekazywane przeglądarce, a nie gwarancja trybu sensora. Diagnostyka zapisuje rozdzielczość i FPS zgłoszone przez kamerę przy uruchomieniu. Pod podglądem pokazywane są aktualne wymiary obrazu video, które mogą zmieniać się po obróceniu telefonu. Proporcje kadru nie zmieniają kwadratowego kształtu QR.

Podgląd kamery oraz odczytu potwierdzenia zachowuje proporcje aktualnych `videoWidth` i `videoHeight`. Jego szerokość i wysokość dopasowują się razem do dostępnego miejsca, także po obrocie telefonu albo zmianie wielkości okna. Jedna obwódka oznacza obszar podglądu. Skaner szuka pól zgodnie z wybraną siatką, próbuje również zamienionych osi i odczytuje kody obrócone o 90°. W kalibracji skaner po nieudanych próbach szuka na miniaturze charakterystycznych pasów i jasnych odstępów między QR. Odczyt poprawnego kodu CAL pozwala zmienić siatkę odbiornika. Jeśli to się nie uda, ustaw zgodne kolumny i wiersze ręcznie. Obrót urządzenia i zmiana rozmiaru podglądu nie uruchamiają ponownie kamery ani nie resetują odebranych danych. Aparat warto skierować na wprost ekranu i zmieścić całe białe marginesy; ułożenie telefonu pionowo lub poziomo pozostaje wyborem użytkownika.

### Jak porównać szybkość na swoich urządzeniach

1. Wybierz ten sam niepoufny plik większy niż 2 953 B, np. kilkadziesiąt KiB. Zachowaj ten sam stan opcji kompresji, korekcję, gęstość, jasność ekranu i położenie urządzeń. Włącz duży widok QR i zmieść całe białe marginesy w kadrze.
2. Odbierz plik w układzie jednego kodu. Zapisz **czas do ukończenia i sprawdzenia całości**, średnią prędkość oraz rzeczywiste tempo nadawcy. Wybierz **Kopiuj diagnostykę** po zakończeniu.
3. Użyj **Reset odbioru**, ustaw inną siatkę na obu urządzeniach i odbierz ten sam plik ponownie. Porównanie jednego kodu przy 10 zmianach/s z dwoma przy 5 zmianach/s utrzymuje tę samą nominalną liczbę kodów/s; osobno można przeprowadzić kalibrację każdego układu i porównać profile bez luk.
4. Powtórz każdy wariant trzy razy i porównaj środkowy wynik. Przy zgłaszaniu wyników dołącz ustawienia obu prób oraz ich raporty diagnostyczne. Sama liczba rozpoznanych QR lub ustawione 20/s nie opisuje czasu potrzebnego do odzyskania pliku.

## Odbiór przy pomijaniu klatek

Nowe małe serie używają kompaktowego protokołu **v3**; duże korzystają z tych samych równań wewnątrz segmentów otoczonych ramką **v4**. Nazwa, rozmiar, SHA-256 i wymiary małego transferu znajdują się w osobnym opisie pliku — manifeście. Nadajnik pokazuje go na początku i ponownie po każdych 16 pakietach danych lub naprawy. Zwykły pakiet v3 ma tylko 36 bajtów nagłówka i 4 bajty CRC32 poza porcją danych, zamiast powtarzać pełne metadane w każdym QR. Przy skanowaniu kamerą odbiornik dołączający w trakcie czeka na kolejny manifest. Wcześniejsze pakiety nie zwiększają postępu.

Przy imporcie wielu obrazów wybierz komplet PNG wraz z opisem pliku w jednej operacji. Opis może znaleźć się na końcu listy. Odbiornik przechowuje do 512 KiB oczekujących danych i w razie potrzeby ponownie skanuje wybrane obrazy po odnalezieniu opisu. Pamięć oczekujących pakietów jest zwalniana po zakończeniu importu.

Nieczytelny obraz lub odmowa dostępu do kamery pozostawia ostatni plik do pobrania. Po rozpoczęciu następnej serii ten plik jest oznaczony jako **Poprzedni wynik**. Zastępuje go nowy ukończony wynik. **Reset odbioru** i **Wyczyść** usuwają go z widoku.

V3 zachowuje systematyczne kody fountain oparte na równaniach XOR, w blokach po najwyżej 32 porcje. Najpierw nadawane są części źródłowe, następnie nowe kody naprawcze. **Części źródłowe są przeplatane między blokami**: najpierw po jednej z każdego bloku, potem kolejne. Krótka przerwa w odczycie rozkłada więc braki między blokami, zamiast pomijać wiele sąsiednich porcji jednego bloku. Zmiana kolejności nie zwiększa liczby pakietów ani nie zmienia formatu v3. Ręczny wybór fragmentu nadal odnosi się do jego położenia w pliku.

Odbiornik zwiększa postęp tylko dla niezależnych równań. Po uzyskaniu pełnego rzędu dla bloku odtwarza jego części, także te, których oryginalnych kodów nie odczytał. Powtórzenia lub zależne równania są pomijane. Po odebraniu manifestu można odtworzyć plik również z samych kodów naprawczych. Nie oznacza to gwarancji odzyskania po dowolnej ustalonej liczbie klatek; potrzeba dostatecznie wielu niezależnych odczytów.

**Uzupełnij brakujące** na odbiorniku zatrzymuje kamerę i tworzy QR z potwierdzeniem postępu. Na nadajniku przycisk **Zeskanuj potwierdzenie** pozwala odczytać ten kod kamerą albo wczytać jego obraz. Potwierdzenie zawiera identyfikację bieżącego transferu, bitmapę ukończonych bloków oraz wskazówkę tempa. W v3 dodatkowo wskazuje potrzebne porcje w maksymalnie 16 nieukończonych blokach i może zalecać tempo 1, 2, 5, 10, 15 albo 20 zmian/s. Potwierdzenia starszych serii zachowują zestaw 1, 2, 5 i 10 zmian/s. Nadajnik najpierw wysyła wskazane porcje, a następnie kody naprawcze tylko dla nieukończonych bloków. Odtwarzanie wznawia użytkownik. Ukończenie całego pliku jest potwierdzane dopiero po zgodnym SHA-256. Potwierdzenie innej sesji jest odrzucane.

Jest to synchronizacja po przekazaniu potwierdzenia, bez ukrytego kanału sieciowego. Ustaw kamerę nadajnika tak, aby obejmowała cały kod zwrotny z ekranu drugiego laptopa. Następnie **Wróć do skanowania** przywraca odbiór z zachowanym postępem.

Skaner po znalezieniu QR śledzi jego położenie i analizuje wycinek z zapasem wokół kodu. Każdy symbol siatki ma osobne śledzenie, maksymalnie 20 naraz. Rozdzielczość stabilnego wycinka jest dobierana do wielkości modułów i czasu dekodowania; nieudany odczyt przywraca dokładniejszą analizę. Po utracie kodu skaner przeszukuje obraz ponownie, również w wyższej rozdzielczości. Płótna są ponownie wymiarowane tylko przy zmianie potrzebnego rozmiaru. Czarne kody na białym tle używają szybkiej ścieżki dekodowania; ponowne wyszukiwanie i import obrazów zachowują obsługę odwróconych kodów.

Skaner dzieli odczyt różnych wycinków między maksymalnie cztery lokalne workery jsQR. Liczba workerów zależy od liczby wycinków i dostępnych procesorów logicznych. Przy braku informacji o procesorach działa jeden worker. W razie awarii aplikacja ponawia tylko brakujące odczyty. Bufory pikseli RGBA są przekazywane do workera przez transfer własności, zamiast kopiowania ich przy każdym odczycie. Skaner zamraża jeden obraz obejmujący potrzebne wycinki całej siatki, a przy stabilnym śledzeniu pomija pozostałą część kadru. Wszystkie kody nadal pochodzą z tej samej klatki. Identyczne wycinki podczas ponownego wyszukiwania są dekodowane tylko raz. Gdy worker jest niedostępny albo zawiedzie, skaner dekoduje w głównym wątku te same zachowane obrazy wycinków. Nie ma kolejki starych klatek ani konwersji binarnej zawartości QR na tekst.

**Gdy odbiornik nie nadąża, nie tworzy rosnącej kolejki obrazów.** W danej chwili przetwarza jedną klatkę, a z kolejnych powiadomień kamery zachowuje tylko najnowszy numer lub czas klatki. Ten oczekujący znacznik nie zawiera pikseli; nowszy zastępuje poprzedni. Po zakończeniu dekodowania i przyjęciu wyników skaner pobiera aktualny obraz z kamery. Dotyczy to także oczekiwania na sprawdzenie i zapis segmentu dużego pliku: następny skan nie startuje przed zakończeniem bieżącej pracy. Worker ma najwyżej jedną paczkę wycinków, bez ukrytej kolejki.

Pośrednie obrazy mogą więc zostać pominięte, co kalibracja wykaże jako braki paczek. Przy transferze pliku kody naprawcze i powtórzenia mogą uzupełnić brakujące informacje; odebrane wcześniej użyteczne porcje pozostają zachowane. To odrębne od pamięci obrazu: mała seria gromadzi dane pliku, a duża składa aktywny segment i zapisuje ukończone części lokalnie. Przy trwałym przeciążeniu zmniejsz tempo, liczbę kodów lub gęstość. Większy bufor zdjęć nie zwiększyłby wydajności dekodera i powodowałby narastające opóźnienie.

**Nadawca również używa lokalnego workera**, który przygotowuje matryce kolejnych kodów poza głównym wątkiem. Przygotowanie jest asynchroniczne i ograniczone do jednej paczki najwyżej dwudziestu kodów naraz; bufor odtwarzania mieści najwyżej trzy gotowe widoki z wyprzedzeniem. Pauza lub zmiana źródła unieważnia nieukończone przygotowanie. Przy braku workera lub jego błędzie dostępne jest kodowanie w głównym wątku. Wyświetlanie odbywa się w rytmie ekranu. Renderer zachowuje jednakowe moduły z całkowitą liczbą pikseli w bitmapie oraz czteromodułowy biały margines. Podgląd dopasowuje całą bitmapę do dostępnego pola; nie zaokrągla jego szerokości w dół o cały moduł na każdej pozycji siatki. Kafelki nie dodają drugiego, dekoracyjnego odstępu. Przeglądarka dopasowuje bitmapę do fizycznych pikseli ekranu, więc poprawność jej odczytu optycznego trzeba sprawdzić kalibracją. Eksport PNG zachowuje całkowity rozmiar modułów bez skalowania. Te zmiany zmniejszają pracę wykonywaną przy przełączaniu obrazów, ale nie przesądzają o szybkości fizycznego odczytu kamerą.

## Statystyki odbioru i diagnostyka

Panel **Statystyki odbioru** znajduje się przy odzyskanym pliku. Pokazuje czas odbioru, liczbę nowych porcji danych oraz odczytanych QR; po zakończeniu także średnią prędkość. Wyniki pozostają widoczne po zatrzymaniu kamery i odebraniu całości. Pauza, pokazanie zwrotnego QR i wznowienie zachowują pomiar. Reset odbioru lub wyczyszczenie strony usuwa go.

W małej serii czas odbioru biegnie od pierwszego zaakceptowanego fragmentu do zakończenia weryfikacji pliku, razem z przerwami. Średnia prędkość kompletnej małej serii to rozmiar pliku podzielony przez ten czas. Przy pojedynczym natychmiastowym odczycie prędkość może pozostać niedostępna. To pomiar odbioru, a nie tempa wyświetlania kodów na drugim urządzeniu.

W dużym transferze v4 prędkość oznacza **bajty nowo zapisane w bieżącej sesji podzielone przez czas tej sesji**: `(savedBytes - restoredBytes) / czas_w_sekundach`. Segmenty przywrócone z magazynu nie zawyżają wyniku. Punkt początkowy zapisanych bajtów jest odtwarzany także po **Reset odbioru** lub **Wyczyść** i bezpośrednim powrocie do skanowania, bez użycia przycisku wznawiania. Raport wskazuje osobno zapisane bajty, przywrócone bajty oraz nietrwały postęp aktualnego segmentu. Nie odtwarza czasu wcześniejszych sesji z zakończonych już zapisów.

Panel nadawcy osobno pokazuje rzeczywiste tempo zmian całej siatki, liczbę kodów/s i czas przygotowania klatki. Ustawione tempo jest celem; wolniejsze kodowanie lub obciążenie przeglądarki może obniżyć liczbę wyświetlonych obrazów.

Szczegóły rozdzielają próby odczytu kamery i poprawnie rozpoznane QR. W małej serii rozróżniają też pakiety dodające nowe niezależne dane i pakiety bez nowych danych; do tych drugich należą powtórzenia oraz zależne równania naprawcze. W v4 licznik użytecznych jednostek postępu oznacza **zapisane segmenty**. Pakiety, które zwiększają rangę bieżącego segmentu, są nadal użyteczne przed jego zatwierdzeniem, chociaż nie zwiększają jeszcze licznika trwale zapisanych części ani bajtów. Nieudana próba rozpoznania obrazu nie oznacza zgubienia osobnego kodu nadawcy. Parametry obrazu i czas analizy klatki pomagają ocenić skaner; zgłoszone przez kamerę FPS nie są gwarancją takiej liczby skutecznych odczytów.

Statystyki podają średni czas przygotowania obrazu, dekodowania i śledzenia oraz maksymalną liczbę równocześnie pracujących workerów dekodera.

Przycisk **Kopiuj diagnostykę** tworzy lokalny raport JSON z wersją aplikacji, licznikami, czasami oraz parametrami transferu i obrazu. Raport nie zawiera nazwy, treści, kluczy, identyfikatora ani sumy pliku, adresu IP czy identyfikatora urządzenia. Nie odczytujemy User-Agent. Gdy schowek jest niedostępny, aplikacja pokazuje tekst do ręcznego skopiowania. Raport nie jest automatycznie wysyłany ani utrwalany. W dużym trybie osobno zapisywane są plik i postęp potrzebne do wznowienia.

## Kompresja pojedynczego pliku i paczki ZIP

Opcja **Zmniejsz pojedynczy plik serii przez ZIP** jest domyślnie wyłączona. Po jej włączeniu pojedynczy plik przeznaczony do serii jest kompresowany lokalnie, a archiwum zastępuje oryginał w transferze tylko wtedy, gdy oszczędza **co najmniej 5% i co najmniej 128 bajtów**, z uwzględnieniem nagłówków ZIP-a. Przy mniejszej korzyści wysyłany jest oryginalny plik. Mały plik do 2 953 B w trybie automatycznym oraz tryb **Jeden QR** zachowują bezpośrednią treść QR. Gotowy ZIP nie jest ponownie pakowany.

Gdy kompresja zostanie użyta w małej serii, interfejs pokazuje archiwum jako wysyłany plik. **Odbiornik pobiera ZIP**, który trzeba rozpakować na urządzeniu; strona nie rozpakowuje go automatycznie. Dotyczy to także konfiguracji `.conf` wysłanej jako skompresowana seria — do WireGuarda importuje się plik wyjęty z archiwum. Limity mechanizmu pakowania pozostają **32 MiB wejścia** oraz **10 MiB gotowego archiwum**. W trybie automatycznym z zaznaczoną kompresją również plik 10–32 MiB może najpierw zostać spakowany do małej serii. Gdy pakowanie przekracza swój limit, wybierz jawnie duży transfer, aby wysłać oryginał. Przy wyłączonej kompresji albo wejściu większym niż 32 MiB plik powyżej 10 MiB trafia bezpośrednio do dużego transferu. Jawny duży tryb zawsze omija kompresję, a gotowe archiwa ZIP nigdy nie są ponownie pakowane.

Wybór lub przeciągnięcie co najmniej dwóch plików uruchamia kompresję ZIP w przeglądarce. Po spakowaniu interfejs pokazuje nazwy plików i rozmiar gotowego archiwum. Przycisk **Pobierz ZIP** pozwala zachować kopię po stronie nadawcy. Odbiornik pobiera jedno archiwum, które rozpakowuje się standardowymi narzędziami urządzenia; strona nie wyodrębnia ani nie uruchamia zawartości archiwów.

Do pakowania można wybrać maksymalnie **100 plików** o łącznym rozmiarze do **32 MiB przed kompresją**. Gotowy ZIP musi mieć najwyżej **10 MiB**, razem z nagłówkami i nazwami. Kompresja może pozwolić na wysłanie większej ilości tekstu; dane już skompresowane mogą się niewiele zmniejszyć. Pliki zbyt duże po spakowaniu są odrzucane przed tworzeniem serii QR.

Pliki znajdują się w głównym katalogu ZIP-a. Nazwy są oczyszczane z elementów ścieżek i niedozwolonych znaków. Powtarzające się nazwy dostają numery, aby nie zastępować innych wpisów. Zawartość każdego pliku jest zachowana bajt po bajcie, także dla pustych plików wewnątrz paczki. ZIP nie jest szyfrowany.

## Prywatność i granice

- Mała seria odczytuje plik przez `File.arrayBuffer()` i przechowuje dane w RAM. Duży nadajnik odczytuje `File.slice()` segmentami po 2 MiB. Kodowanie, odczyt obrazów i skanowanie kamery wykonuje przeglądarka.
- Brak wysyłania danych, analityki sieciowej, cookies, localStorage, IndexedDB, zdalnej telemetrii i skryptów pobieranych z CDN. Biblioteki są dołączone lokalnie w `assets/`. Liczniki diagnostyczne pozostają w pamięci strony; użytkownik może je skopiować.
- Mały tryb nie utrwala plików w magazynie witryny. **Duży odbiór po jawnym włączeniu zapisu przechowuje lokalnie w OPFS nazwę, opis, sumy kontrolne, zweryfikowane segmenty i wynik**, aby umożliwić wznowienie. Te dane pozostają po zamknięciu strony do ich usunięcia w aplikacji lub przez przeglądarkę. Nie są przesyłane na serwer.
- Polityka CSP blokuje połączenia `connect-src`, zewnętrzne skrypty, formularze i obiekty. GitHub Pages otrzymuje zwykłe żądania pobrania plików strony; zawartość konfiguracji nie trafia do tych żądań.
- Kamera wymaga HTTPS i zgody użytkownika. Uruchamia się wyłącznie przyciskiem i zatrzymuje po odebraniu całego pliku, ręcznym zatrzymaniu, zmianie trybu, ukryciu strony lub jej opuszczeniu. Przy serii pozostaje aktywna po pierwszym fragmencie. Wczytanie obrazów jest alternatywą dla kamery.
- Seria i zwrotne potwierdzenia pozostają lokalne. Pakiet v3 zawiera identyfikator transferu i CRC32; metadane oraz SHA-256 pliku są w manifeście. V4 dodatkowo wiąże segment z całością przez uporządkowaną sumę segmentów. Odbiornik nie łączy obcych plików i udostępnia wynik po sprawdzeniu całości. Sumy kontrolne służą wykrywaniu błędów; nie są szyfrowaniem ani uwierzytelnieniem nadawcy. Potwierdzenie także nie stanowi kryptograficznego uwierzytelnienia urządzenia.
- Próba dobierania tempa zawiera wyłącznie dane syntetyczne i własny losowy identyfikator. Wynik próby przekazuje się QR-em. Workery kodera i dekodera są lokalnymi plikami strony i nie wysyłają danych pliku ani obrazów przez sieć.
- Podgląd zawartości jest domyślnie zamknięty; tekst jest wstawiany wyłącznie przez `textContent` i nie jest wykonywany. Linki z obcych kodów QR nigdy nie otwierają się automatycznie.
- Prywatny klucz w pliku lub QR pozostaje poufny. Nie publikuj swoich konfiguracji ani zrzutów ekranu z kodem w repozytorium.
- „Wyczyść” usuwa wyniki i odwołania do danych z bieżącego widoku. Trwały duży odbiór usuwa się osobno przez **Usuń zapisany transfer**. Żadna z tych operacji nie stanowi gwarancji kryminalistycznego wymazania pamięci przeglądarki lub systemu.

## Format i ograniczenia

Jeden zwykły kod: maksymalnie **2 953 bajty**. Do 2 331 bajtów używana jest korekcja M, powyżej korekcja L. Limit dotyczy bajtów, a nie liczby liter. Duże kody wymagają ostrego obrazu i odpowiedniej wielkości na ekranie.

Mała seria v3: maksymalnie **10 MiB (10 485 760 bajtów)**, domyślnie po **384 bajty pliku na porcję**, z opcją gęstszego kodu po **600 bajtów**. Maksymalny plik ma odpowiednio 27 307 lub 17 477 części danych; dochodzą manifesty i naprawy. Zmiana gęstości tworzy nową małą serię i wymaga resetu jej odbioru. Duży transfer v4: maksymalnie **200 MiB**, najwyżej 100 segmentów po 2 MiB, z takimi samymi porcjami 384/600 B. Jego zweryfikowane segmenty mogą zostać wznowione po zmianie gęstości. Wartość **1, 2, 5, 10, 15 lub 20** oznacza zmiany całej siatki/s; siatka zawiera od jednego do dwudziestu kodów. Skuteczna szybkość zależy od kamery, ekranu, oświetlenia, ostrości oraz odsetka nowych niezależnych odczytów.

Przed odtwarzaniem strona pokazuje **szacowany czas przebiegu** dla wszystkich sześciu prędkości. Dla małej serii obejmuje części źródłowe, okresowe manifesty i liczbę kodów pokazywanych naraz: `ceil((N + ceil(N / 16)) / liczba_kodów) / tempo`, gdzie `N` oznacza liczbę części źródłowych. W dużym trybie szacunek obejmuje **wszystkie potrzebne segmenty oraz wybrany zapas 25%, 50% lub 100% napraw**, wraz z ich manifestami. Po zbiorczym potwierdzeniu uwzględnia brakujące segmenty. To czas planowanego przebiegu, bez gwarancji zakończenia: pominięcia, dalsze powtórzenia, kodowanie, zapis i sprawdzanie pliku mogą go wydłużyć. Przy ręcznym pozostaniu na jednym segmencie naprawa może trwać bez ograniczenia. Duplikaty i manifesty nie zawyżają postępu. Wskazówka tempa jest przekazywana nadawcy dopiero w zwrotnym QR.

Protokół jest opisany w [protocol.md](protocol.md). Jest przeznaczony do przesyłania między dwoma egzemplarzami tej strony. V3 jest własnym binarnym formatem fountain/FEC, a v4 dodaje segmenty i trwały postęp; nie implementują UR ani RaptorQ. Odbiornik zachowuje odczyt serii **v1 i v2**, małe nowe serie tworzy jako v3, a duże jako v4. Starsze strony wymagają odświeżenia przed nowym formatem. Nazwa pliku jest oczyszczana i ograniczana do 120 bajtów UTF-8. W v4 uczestniczy w tożsamości transferu, ale nie zmienia jego zawartości.

Pliki i fragmenty są kodowane jako segmenty byte. Odczyt wykorzystuje `jsQR.binaryData`, a pobieranie odtworzone bajty. Dzięki temu konwersja zachowuje UTF-8, BOM, CRLF/LF, końcowe spacje i dane binarne. Nazwa pliku nie jest częścią zwykłego QR, dlatego trzeba ją wybrać po odczytaniu. Seria zawiera nazwę w metadanych. Plik z innego skanera lub kod korzystający ze specjalnych trybów tekstowych może wymagać interpretacji zgodnej z jego formatem.

Prefiksy `WGQR-XFR`, `WGQR-ACK`, `WGQR-LRG`, `WGQR-LAK`, `WGQR-CAL` i `WGQR-SET` są zarezerwowane dla ramek serii, potwierdzeń oraz próby i jej wyniku. Pliki zaczynające się od któregoś z tych ośmiobajtowych prefiksów trzeba przesłać w serii, nawet jeśli są małe, aby odbiornik mógł jednoznacznie rozpoznać format. QR z potwierdzeniem albo danymi próby nie jest pobierany jako plik.

Obrazy: do 20 MB i 50 megapikseli, z dodatkowym limitem dłuższego boku 20 000 pikseli. Obsługiwane formaty obrazu zależą od przeglądarki. PNG i JPG są zalecane. Kod musi mieścić się w kadrze razem z jasnym marginesem. SVG nie jest wczytywany.

## Pliki i publikacja

- `index.html`, `styles.css`, `app.js` — interfejs i obsługa plików/kamery.
- `assets/qr-reception.js` — przechowywanie wyniku, pobieranie i import wielu obrazów.
- `assets/qr-video.js` — dostęp do kamery, pętla skanowania i rozmiar podglądu.
- `assets/qr-dashboard.js` i `assets/qr-diagnostics.js` — prezentacja wyników kalibracji i statystyk odbioru.
- `assets/qr-samples.js` — obsługa wbudowanych przykładów.
- `manifest.webmanifest`, `sw.js`, `assets/pwa.js`, `assets/pwa.css` i ikony PNG — instalacja i działanie offline. Przy wydaniu zmień wersję pamięci podręcznej w `sw.js` i sprawdź zgodność listy plików z odnośnikami w HTML.
- `assets/qr-core.js` — gotowy, samodzielny bundle kodera i dekodera.
- `assets/qr-render.js` — bitmapa z całkowitą liczbą pikseli na moduł, podgląd wypełniający pole i ponowne wykorzystanie bufora obrazu.
- `assets/qr-encoder.js`, `assets/qr-encoder-worker.js` — asynchroniczne przygotowanie najwyżej dwudziestu matryc QR w lokalnym workerze, anulowanie i awaryjny powrót do głównego wątku.
- `assets/qr-transfer.js` — zgodność z poprzednim protokołem v1.
- `assets/qr-resilient.js` — kompaktowy protokół v3, odczyt v1/v2, równania naprawcze, manifesty, składanie pliku, zwrotne potwierdzenia i sprawdzanie integralności.
- `assets/qr-live.js`, `assets/qr-duplex.js` — potwierdzenia w trakcie nadawania, sterowanie tempem i obsługa kamery nadajnika.
- `assets/qr-presentation.js` — pełny ekran, wygaszanie sterowania i podtrzymywanie ekranu.
- `assets/qr-large.js` — protokół v4 do 200 MiB, tożsamość całego pliku, segmenty po 2 MiB, zbiorcze potwierdzenia i wznawianie.
- `assets/qr-large-store.js` — magazyn OPFS, kontrola zapisanych segmentów, blokada między kartami i sekwencyjne składanie wyniku.
- `assets/qr-playback.js` — plan kolejnych pakietów dla jednego do dwudziestu kodów, przeplatanie bloków v3, manifesty i naprawa wskazanych części.
- `assets/qr-camera.js` — lokalny skaner z niezależnym śledzeniem siatki do 5 × 4, wspólnym przechwytywaniem wycinków, szukaniem w obu orientacjach i doborem rozdzielczości.
- `assets/qr-decoder-worker.js` — dekodowanie QR poza głównym wątkiem, z zachowaniem binarnej zawartości.
- `assets/qr-calibration.js` — nieruchome ustawianie kadru, syntetyczne profile siatki/tempa/gęstości, liczenie luk i okien czasu oraz zwrotny QR wyniku bez luk; zgodność ze starszymi próbami.
- `assets/qr-calibration-view.js` — model mapy odbioru: rzeczywista liczba modułów QR, statusy oczekiwania/pomiaru/wyniku i dane tabel dla każdej gęstości, bez tworzenia przykładowych odczytów.
- `assets/qr-telemetry.js` — lokalne liczniki, pomiar czasu oraz raport diagnostyczny z ograniczonym zestawem pól.
- `assets/zip-core.js` — samodzielny bundle tworzenia standardowych archiwów ZIP.
- `protocol.md` — specyfikacja binarna i API protokołu serii.
- `assets/favicon.svg` — lokalna ikona.
- `vendor-licenses.txt` — licencje dołączonych bibliotek.
- `development/` — przypięte zależności, źródło bundla, skrypt budowania i testy.

Strona nie potrzebuje backendu ani kompilacji do uruchomienia. GitHub Pages publikuje ten katalog z istniejącej gałęzi `main`. Nie zmienia aplikacji portfolio ani innych podstron.

## Odtworzenie biblioteki i testy

Z katalogu `wireguard-qr/development`:

```sh
npm ci
npm run build
npm test
```

Budowanie zapisuje `../assets/qr-core.js`, `../assets/zip-core.js`, wspólny plik `../vendor-licenses.txt` i metadane z SHA-256. Osobne polecenia `npm run build:qr` i `npm run build:zip` przebudowują wybraną bibliotekę i zachowują komplet licencji. Wersje zależności są przypięte. Skrypty protokołów i skanera nie wymagają budowania.

Testy używają wyłącznie syntetycznych danych i obejmują zarówno rzeczywiste PNG, jak i obrazy pikselowe odczytywane przez jsQR. Sprawdzają m.in. BOM, CRLF, polskie znaki, emoji, dane binarne, białe znaki, kody odwrócone i graniczne rozmiary, a także utracone/przemieszane/powtórzone fragmenty serii, izolowanie sesji, uszkodzone nagłówki, CRC, SHA-256 i reset podczas asynchronicznego sprawdzania pliku. Scenariusze protokołu obejmują zgodność v1/v2, kompaktowe pakiety v3, oczekiwanie na manifest, odtwarzanie z kodów naprawczych i naprawę wskazanych części po potwierdzeniu. Plan nadawania ma testy przeplatania bloków, przerw obejmujących kolejne obrazy, przywracania pozycji po pauzie i pomijania ukończonych bloków. Próba ustawień sprawdza zakresy CAL/SET, zgodność bajtów starszych wersji v1/v2/v3/v4/v5, wszystkie 15 dawnych siatek v4, 10 poziomych wariantów v5 oraz 11 wariantów v6, brakujące paczki, duplikaty, osobne okna czasu oraz wybór kompletnego profilu bez zastępowania go szybszym profilem z lukami. Testy aplikacji obejmują mapę 66 profili, widoczność całkowicie nieodczytanych siatek po zakończeniu, zastosowanie wyniku 5 × 4 oraz aktualizację mapy raz na klatkę kamery zawierającą 20 kodów. Osobne regresje sprawdzają zachowanie trybu, mapy i kamery przy obcych i pustych QR, uszkodzonym CAL oraz mieszanej klatce zawierającej CAL i dane pliku.

Testy skanera wykorzystują syntetyczny obraz, śledzą niezależne symbole, sprawdzają ponowne znalezienie kodu i współrzędne po przycięciu wspólnego kadru. Obejmują rzeczywisty odczyt pikseli siatek 2 × 2, 3 × 3, 4 × 2, 5 × 3 i 5 × 4 oraz odtworzenie asymetrycznych siatek po obrocie całego obrazu o 90°. Testy workerów sprawdzają zgodność bajtów, pojedyncze przechwycenie klatki dla dwudziestu pól, przekazywanie buforów, ograniczenie oczekującej pracy, zmianę siatki, reset, spóźnione odpowiedzi i awarie. Dekoder po awarii musi odtworzyć ten sam przechwycony obraz nawet wtedy, gdy bieżący obraz kamery już się zmienił. Testy renderera weryfikują odtworzenie bajtów, margines oraz rozmiar modułów przy różnych gęstościach ekranu. **Nie są to pomiary transferu fizyczną kamerą** i nie dowodzą konkretnego przyspieszenia na konkretnym urządzeniu.

Testy ZIP (`npm run test:zip`) sprawdzają standardowym czytnikiem Pythona zgodność bajtów i nazw, kompresję, limity, przerwanie pakowania oraz odtworzenie archiwum z przemieszanych fragmentów serii; wymagają Pythona 3 dostępnego jako `py` w Windows lub `python3` w innych systemach.

Testy dużego transportu sprawdzają stałą tożsamość przy zmianie gęstości, odczyt źródła wyłącznie segmentami, utratę manifestów, naprawę FEC, pełną zgodność binarną, granice pakietów, wznowienie i odrzucanie spóźnionych operacji. ACK nie może potwierdzić segmentu przed trwałym zapisem; wynik nie może być udostępniony przed zgodnym uporządkowanym rootem. Reprezentatywne manifesty, dane, naprawy i potwierdzenia v4 przechodzą również przez rzeczywiste kodowanie QR i odczyt jsQR. Test magazynu dyskowego nie zastępuje sprawdzenia limitów i zachowania OPFS na docelowym urządzeniu.

Z tego samego katalogu można uruchomić testy dużego transferu osobno:

```sh
npm run test:large
npm run test:large:200mib
```

Pierwsze polecenie sprawdza protokół, zapis i scenariusze integracyjne dużego transferu. Drugie jest **osobnym, uruchamianym świadomie testem pełnych 200 MiB**: przesyła wszystkie ramki przez nadajnik, kolektor i magazyn dyskowy, składa wynik oraz porównuje go z niezależnie wyliczonym SHA-256 oryginału. Weryfikuje też tożsamość opartą na uporządkowanych sumach segmentów. Pełny strumień jest przekazywany jako bajty ramek, bez rasteryzacji każdego QR. Czas tego testu opisuje wykonanie lokalnego pipeline'u programowego, **nie prędkość kamery ani fizycznego transferu optycznego**.

### Testy przeglądarkowe

W katalogu `development` po `npm ci` uruchom poniższe polecenia.

```sh
npx playwright install chromium
npm run test:browser
```

Polecenie `npm run profile:scanner` w katalogu `development` porównuje jeden worker z automatycznym doborem liczby workerów w Chromium. Analizuje nieruchome, syntetyczne siatki na klatce 1920 × 1080. Wynik opisuje koszt skanowania i liczbę poprawnie odczytanych symboli.

Polecenie `npm run profile:transfer` mierzy przesłanie **Testu 100 KiB** między dwiema instancjami strony w jednym Chromium. Domyślna siatka to 3 × 2, porcja 384 B, początkowe tempo 5 zmian/s. Symulator umieszcza bitmapy kodów na dwóch płótnach 1920 × 1080 i podaje ich obraz do wirtualnych kamer. Czas odbioru obejmuje oczekiwanie na opis pierwszej klatki przed uruchomieniem animacji. Osobno mierzony jest czas do potwierdzenia na nadajniku. Skrypt pobiera wynik i porównuje wszystkie bajty. Przykładowe porównanie dwóch układów uruchomisz przez `npm run profile:transfer -- --grids=2x1,3x2 --rate=5 --bytes=384`. Symulacja pomija fizyczną optykę, oświetlenie i synchronizację ekranu z kamerą. Do oceny konkretnej pary laptopów potrzebny jest pomiar na tej parze.

Playwright uruchamia lokalny serwer testowy na `127.0.0.1:4189`. Sprawdza widoczność przycisków na ekranach laptopów, instalowalność aplikacji, pracę bez sieci, import PNG, zachowanie ostatniego wyniku po błędzie, kalibrację oraz zapis OPFS. Test dwóch niezależnych okien przekazuje obrazy QR z płótna nadawcy do symulowanej kamery odbiornika i odsyła potwierdzenie tą samą drogą. Testy używają wyłącznie syntetycznych danych i nie otwierają fizycznej kamery.

## Biblioteki i dokumentacja

- [node-qrcode 1.5.4](https://github.com/soldair/node-qrcode) — kodowanie bajtów i limity QR; MIT.
- [jsQR 1.4.0](https://github.com/cozmo/jsQR) — odczyt QR z pikseli i `binaryData`; Apache-2.0.
- [fflate 0.8.2](https://github.com/101arrowz/fflate) — kompresja DEFLATE i standardowe archiwa ZIP; MIT. Dołączona lokalnie, bez workerów i zewnętrznych połączeń.
- [WireGuard dla iOS](https://apps.apple.com/pl/app/wireguard/id1441195209) — import konfiguracji z pliku i QR.
- [Kod skanera WireGuard dla iOS](https://git.zx2c4.com/wireguard-apple/tree/Sources/WireGuardApp/UI/iOS/ViewController/QRScanViewController.swift) — interpretuje odczytany QR jako całą konfigurację.
- [Animated QRs — Blockchain Commons](https://developer.blockchaincommons.com/animated-qrs/) — omówienie idei animowanych QR i standardu UR; nasza strona korzysta z własnego formatu binarnego.

Pełne licencje zależności są dostępne lokalnie w `vendor-licenses.txt`.
