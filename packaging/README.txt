Sherlock BARo ANDA — 설치와 실행
자세한 설치와 실행(데이터 두 길 · 포트 · 서버 주소): 설치와_실행.txt · 이 판에서 시험할 것: docs\CHECK_rc<번호>.md

1. 이 폴더를 원하는 곳에 풉니다(폴더 이름은 그대로 두어도 됩니다).
2. Windows: run.bat 을 두 번 누릅니다.
   - 처음 한 번은 wheels\ 의 꾸러미로 backend\.venv 를 만듭니다(인터넷 없이, 몇 분).
   - PC 에 Python 3.12 가 있어야 합니다(없으면 run.bat 이 알려 줍니다).
3. 브라우저에서 http://127.0.0.1:8010 을 엽니다.

다른 PC 에서도 화면을 열게 하려면: run.bat 8010 8011 0.0.0.0
판을 바꿔도 자료를 이어 쓰려면: 자료 폴더의 경로를 r2r_home.txt 의 첫 줄에 적습니다.
DB 사이트 설정의 본: config\sites.example.yaml · config\secrets.example.yaml
바뀐 것: 화면의 [바뀐 것] 또는 docs\CHANGELOG.md
