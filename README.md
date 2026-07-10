# horizons-explore
horizons explore page for horizons.hackclub.com
horizons repo [here](https://github.com/hackclub/horizons)

## run
instructions for running explore page locally
### backend
.env values:
- HCA_CLIENT_ID - Client ID for HCA OAuth app
- HCA_CLIENT_SECRET - Client Secret for HCA OAuth app
- FRONTEND_ORIGIN - URL for frontend origin
- HCA_REDIRECT_URI - Redirect URL for HCA OAuth app

after populating .env:  
```bash
git clone https://github.com/utkrstht/horizons-explore

# setup backend
cd backend
pip install -r requirements.txt

# populate .env.example with the values
# rename .env.example to .env
cp .env.example .env

# run server
python server.py
```
### frontend
setup frontend to send requests to local backend:
- on line 40, where script.js is imported, change the data-api variable to `http://localhost:6767/project.json" or your backend url
```bash
cd frontend/

# start http server
py -m http.server 8080
```
now, visit `http://localhost:8080`!

## why
fym why  
i wan see project  

## features
- see project
- report project
- search project
- filter project
- comment on project
- report comment
- hca authentication
- comment filtering so no bad bad
- admin panel

## hca safety
we take your name, email, slack id, and i think a few others lol  
it's safe i think so don't worry 

## ai usage
very.  
frontend first and second revision  
scraper first revision  
server toctou bug fixes  

## epic outro
made with very love  
ily twin <3  
copyleft utkrstht  

