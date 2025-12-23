# frozen_string_literal: true

class GithubOauthService
  OAUTH_URL = "https://github.com/login/oauth/authorize"
  TOKEN_URL = "https://github.com/login/oauth/access_token"
  USER_URL = "https://api.github.com/user"
  USER_EMAILS_URL = "https://api.github.com/user/emails"
  ORGS_URL = "https://api.github.com/user/orgs"

  def initialize
    @client_id = GlobalConfig.get("GITHUB_CLIENT_ID")
    @client_secret = GlobalConfig.get("GITHUB_CLIENT_SECRET")
  end

  def authorization_url(redirect_uri:, state:, scope: "read:user,user:email,read:org")
    params = {
      client_id: @client_id,
      redirect_uri: redirect_uri,
      scope: scope,
      state: state,
    }
    "#{OAUTH_URL}?#{params.to_query}"
  end

  def exchange_code_for_token(code:)
    response = HTTParty.post(TOKEN_URL, {
      body: {
        client_id: @client_id,
        client_secret: @client_secret,
        code: code,
      },
      headers: { "Accept" => "application/json" },
    })

    return nil unless response.ok?

    response.parsed_response["access_token"]
  end

  def fetch_user(access_token:)
    response = HTTParty.get(USER_URL, {
      headers: auth_headers(access_token),
    })

    return nil unless response.ok?

    response.parsed_response
  end

  def fetch_user_primary_email(access_token:)
    response = HTTParty.get(USER_EMAILS_URL, {
      headers: auth_headers(access_token),
    })

    return nil unless response.ok?

    emails = response.parsed_response
    primary = emails.find { |e| e["primary"] && e["verified"] }
    primary&.dig("email")
  end

  def fetch_user_orgs(access_token:)
    response = HTTParty.get(ORGS_URL, {
      headers: auth_headers(access_token),
    })

    return nil unless response.ok?

    response.parsed_response
  end

  private
    def auth_headers(token)
      {
        "Authorization" => "Bearer #{token}",
        "Accept" => "application/vnd.github.v3+json",
        "User-Agent" => "Flexile-App",
      }
    end
end
