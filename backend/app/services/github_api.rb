# frozen_string_literal: true

class GithubApi
  BASE_URL = "https://api.github.com"
  PR_URL_REGEX = %r{\Ahttps://github\.com/([^/]+)/([^/]+)/pull/(\d+)}

  class << self
    def fetch_pr(owner:, repo:, pr_number:)
      url = "#{BASE_URL}/repos/#{owner}/#{repo}/pulls/#{pr_number}"
      response = HTTParty.get(url, headers: default_headers)

      return nil unless response.ok?

      parse_pr_response(response.parsed_response)
    end

    def fetch_issue(owner:, repo:, issue_number:)
      url = "#{BASE_URL}/repos/#{owner}/#{repo}/issues/#{issue_number}"
      response = HTTParty.get(url, headers: default_headers)

      return nil unless response.ok?

      response.parsed_response
    end

    def parse_pr_url(url)
      match = url&.match(PR_URL_REGEX)
      return nil unless match

      { owner: match[1], repo: match[2], pr_number: match[3].to_i }
    end

    def extract_bounty_from_labels(labels)
      labels.each do |label|
        label_name = label.is_a?(Hash) ? label["name"] : label.to_s
        match = label_name&.match(/\$(\d+(?:,\d{3})*(?:\.\d{2})?)/)
        return parse_money(match[1]) if match
      end
      nil
    end

    private
      def default_headers
        {
          "Accept" => "application/vnd.github.v3+json",
          "User-Agent" => "Flexile-App",
        }
      end

      def parse_pr_response(data)
        {
          number: data["number"],
          title: data["title"],
          state: data["state"],
          merged: data["merged"] || false,
          merged_at: data["merged_at"],
          author: data.dig("user", "login"),
          author_id: data.dig("user", "id"),
          labels: data["labels"] || [],
          html_url: data["html_url"],
          repo_owner: data.dig("base", "repo", "owner", "login"),
          repo_name: data.dig("base", "repo", "name"),
        }
      end

      def parse_money(str)
        (str.delete(",").to_f * 100).to_i
      end
  end
end
