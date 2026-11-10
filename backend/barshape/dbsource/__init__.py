"""SQL Server source of stacker data (log.BarsData): sites, connections, queries, normalisation.

Credentials never live in the repository: config/sites.yaml holds host / database / user / time
zone, the password comes from config/secrets.yaml or R2R_DB_PW_<SITE> (both outside git).
"""
